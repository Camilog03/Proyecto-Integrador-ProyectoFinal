import { h, icon, reemplazar, agregar } from "../lib/dom.js";
import { t } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { ubicar } from "../lib/horario.js";
import { encabezado, vacio } from "../components/widgets.js";

// Ubicación de las clases: une el horario del alumno con las sedes y salones que registra el administrador.
export default async function ubicacion({ onLeave, query }) {
  const [sedes, horario] = await Promise.all([api.places(), api.schedule()]);
  const clases = (horario?.entries ?? []).map((e, i) => ({ ...e, i, ...ubicar(e, sedes) }));
  const hoy = ((new Date().getDay() + 6) % 7) + 1;
  const pedida = clases[Number(query?.get("clase"))] ?? null;
  let dia = pedida ? pedida.day : clases.some((c) => c.day === hoy) ? hoy : 0; // 0 = toda la semana
  let activa = pedida;

  const raiz = h("div");
  const mapaEl = h("div", { class: "mapa", role: "region", "aria-label": t("loc.mapLabel") });
  const lista = h("div", { class: "apilado" });
  const chips = h("div", { class: "pestanas", role: "group", "aria-label": t("loc.dayFilter") });
  let map;
  const marcadores = new Map(); // id de sede o salón → marcador

  const lugar = (c) => [c.room, c.sede?.name ?? c.building].filter(Boolean).join(" · ");

  function pintarChips() {
    const dias = [...new Set(clases.map((c) => c.day))].sort();
    reemplazar(
      chips,
      [0, ...dias].map((d) => h("button", { type: "button", class: "btn btn-fantasma btn-sm", "aria-pressed": d === dia ? "true" : "false", onclick: () => ((dia = d), pintarChips(), pintarLista()) }, d === 0 ? t("loc.allWeek") : d === hoy ? `${t(`day.${d}`)} (${t("sched.today")})` : t(`day.${d}`))),
    );
  }

  function pintarLista() {
    const items = clases.filter((c) => !dia || c.day === dia);
    reemplazar(
      lista,
      items.length
        ? [1, 2, 3, 4, 5, 6, 7]
            .map((d) => ({ d, items: items.filter((c) => c.day === d) }))
            .filter((g) => g.items.length)
            .map((g) =>
              h(
                "section",
                { "aria-label": t(`day.${g.d}`) },
                dia ? null : h("h3", null, t(`day.${g.d}`)),
                h(
                  "div",
                  { class: "apilado" },
                  g.items.map((c) =>
                    h(
                      "button",
                      { type: "button", class: `tarjeta interactiva${activa === c ? " activa" : ""}`, "aria-pressed": activa === c ? "true" : "false", onclick: () => enfocar(c, true) },
                      h("strong", null, c.name),
                      h("div", { class: "texto-suave" }, `${t(`day.${c.day}`)} · ${c.start} – ${c.end}`),
                      h("div", { class: "fila", style: "gap:.35rem" }, icon("pin", 16), lugar(c) || "—"),
                      c.sede ? null : h("small", { class: "form-error", style: "margin:0" }, t("loc.unknownCampus")),
                      c.professor ? h("small", { class: "texto-suave" }, c.professor) : null,
                    ),
                  ),
                ),
              ),
            )
        : [vacio("pin", t("loc.empty"))],
    );
  }

  function enfocar(c, desplazar) {
    activa = c;
    pintarLista();
    const mk = (c.salon?.latitude != null && marcadores.get(c.salon.id)) || (c.sede && marcadores.get(c.sede.id));
    if (mk && map) {
      map.flyTo(mk.getLatLng(), 17, { duration: 0.6 });
      mk.setPopupContent(popup(c.sede?.name ?? "", `${c.name} · ${c.room}`));
      mk.openPopup();
      if (desplazar) mapaEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function popup(titulo, detalle) {
    const div = document.createElement("div");
    const b = document.createElement("strong");
    b.textContent = titulo;
    div.append(b);
    if (detalle) div.append(document.createElement("br"), detalle);
    return div;
  }

  agregar(raiz, 
    encabezado(t("nav.ubicacion"), t("loc.subtitle")),
    horario?.entries?.length
      ? h("div", { class: "apilado" }, chips, h("div", { class: "rejilla-2", style: "grid-template-columns:1fr 1.2fr;align-items:start" }, lista, mapaEl))
      : h("div", { class: "apilado" }, vacio("calendar", t("loc.noSchedule"), h("a", { class: "btn btn-unimetas", href: "/horario" }, icon("upload", 18), t("loc.loadSchedule"))), mapaEl),
    h("p", { class: "campo-ayuda", style: "margin-top:1rem" }, t("loc.coordsNote")),
  );
  pintarChips();
  pintarLista();

  // Leaflet se carga después de mostrar la lista (pesa y no es lo primero que se ve).
  queueMicrotask(async () => {
    try {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      const conCoord = sedes.filter((s) => s.latitude != null);
      map = L.map(mapaEl, { scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
      const pin = (cls) => L.divIcon({ className: `pin-mapa ${cls}`, html: "<span></span>", iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -24] });
      for (const s of conCoord) {
        const mk = L.marker([Number(s.latitude), Number(s.longitude)], { icon: pin("sede"), title: s.name, keyboard: true, alt: s.name }).addTo(map);
        mk.bindPopup(popup(s.name, s.address ?? ""));
        marcadores.set(s.id, mk);
        for (const r of s.classrooms ?? []) {
          if (r.latitude == null) continue;
          const m2 = L.marker([Number(r.latitude), Number(r.longitude)], { icon: pin("salon"), title: r.room_code, keyboard: true, alt: r.room_code }).addTo(map);
          m2.bindPopup(popup(s.name, r.room_code));
          marcadores.set(r.id, m2);
        }
      }
      if (conCoord.length > 1) map.fitBounds(conCoord.map((s) => [Number(s.latitude), Number(s.longitude)]), { padding: [30, 30], maxZoom: 16 });
      else map.setView(conCoord[0] ? [Number(conCoord[0].latitude), Number(conCoord[0].longitude)] : [4.0847, -76.1965], 15);
      if (activa) enfocar(activa, false);
    } catch {
      reemplazar(mapaEl, h("p", { class: "estado-vacio" }, t("loc.mapError")));
    }
  });
  onLeave(() => map?.remove());
  return raiz;
}
