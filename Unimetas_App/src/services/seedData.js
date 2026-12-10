// Malla REAL: Ingeniería de Sistemas (PAIS) · código 3743 · jornada diurna · Univalle
// Resolución 047 de 16 de abril de 2020 (malla 2020, 10 semestres, 154 créditos).
// Transcrita del diagrama oficial "Malla 047". Los prerrequisitos se leyeron de las flechas:
// el administrador puede corregirlos desde el panel si la universidad los cambia.
// Esta es la única fuente: la usan el modo demo y el script que genera supabase/seed.sql.

export const id = (tipo, n) => `${tipo}-0000-4000-8000-${String(n).padStart(12, "0")}`;

const PROGRAMA = id("a0000001", 1);

// [código, nombre, créditos, semestre, [prerrequisitos]]. Las electivas no tienen código oficial: se usa EC-/EP-.
export const MALLA_3743 = [
  ["111023C", "Matemáticas Básicas", 3, 1, []],
  ["404002C", "Deporte y Salud", 2, 1, []],
  ["750012C", "Fundamentos de Programación Imperativa", 3, 1, []],
  ["701002C", "Taller de Ingeniería I", 3, 1, []],
  ["701001C", "Inserción a la Vida Universitaria", 2, 1, []],
  ["750046C", "Introducción a la Ingeniería de Sistemas", 2, 1, []],

  ["111021C", "Cálculo Monovariable", 3, 2, ["111023C"]],
  ["111038C", "Álgebra Lineal", 3, 2, ["111023C"]],
  ["750015C", "Fundamentos de Programación Orientada a Objetos", 3, 2, ["750012C", "701002C"]],
  ["750004C", "Matemáticas Discretas I", 4, 2, ["750012C"]],
  ["204133C", "Comprensión y Producción de Textos Académicos Generales", 2, 2, []],
  ["EC-1", "Electiva Complementaria I", 3, 2, []],

  ["111022C", "Cálculo Multivariable", 3, 3, ["111021C"]],
  ["106012C", "Física I + Laboratorio", 4, 3, ["111021C"]],
  ["750014C", "Fundamentos de Programación Orientada a Eventos", 3, 3, ["750015C"]],
  ["750005C", "Matemáticas Discretas II", 4, 3, ["750004C"]],
  ["EC-2", "Electiva Complementaria II", 3, 3, []],

  ["761001C", "Probabilidad y Estadística", 3, 4, ["111021C"]],
  ["111026C", "Ecuaciones Diferenciales", 3, 4, ["111022C"]],
  ["750013C", "Fundamentos de Programación Funcional y Concurrente", 3, 4, ["750014C"]],
  ["750001C", "Sistemas Operativos", 4, 4, ["750014C"]],
  ["750006C", "Bases de Datos", 4, 4, ["750015C"]],

  ["750016C", "Simulación y Computación Numérica", 3, 5, ["761001C", "111026C", "111038C", "106012C"]],
  ["750009C", "Desarrollo de Software I", 3, 5, ["750006C"]],
  ["750017C", "Fundamentos de Interpretación y Compilación de LP", 3, 5, ["750013C"]],
  ["750008C", "Análisis y Diseño de Algoritmos I", 3, 5, ["750005C", "750015C"]],
  ["750010C", "Fundamentos de Redes", 3, 5, ["750001C"]],
  ["760016C", "Ingeniería Económica", 3, 5, ["111022C"]],

  ["750021C", "Desarrollo de Software II", 3, 6, ["750009C"]],
  ["750018C", "Proyecto Integrador I", 4, 6, ["750009C"]],
  ["750020C", "Análisis y Diseño de Algoritmos II", 3, 6, ["750008C", "750017C"]],
  ["750023C", "Infraestructuras Paralelas y Distribuidas", 3, 6, ["750010C"]],
  ["750022C", "Inteligencia Artificial", 4, 6, ["750013C", "761001C"]],

  ["730026C", "Seminario en Constitución, Legislación y Ética de la Profesión", 2, 7, []],
  ["750027C", "Desarrollo de Software III", 3, 7, ["750021C"]],
  ["750026C", "Desarrollo de Aplicaciones para Dispositivos Móviles", 3, 7, ["750021C"]],
  ["750024C", "Ciberseguridad", 3, 7, ["750010C", "750016C"]],
  ["750025C", "Introducción a la Ciencia de los Datos", 3, 7, ["750022C", "750006C"]],

  ["EP-1", "Electiva Profesional I", 3, 8, []],
  ["750031C", "Introducción a la Gestión de Proyectos de Software", 3, 8, ["750021C"]],
  ["750037C", "Proyecto Integrador II", 4, 8, ["750027C", "750018C", "750025C"]],
  ["750036C", "Seminario de Trabajo de Grado", 2, 8, ["750020C"]],
  ["730078C", "Impactos Ambientales", 3, 8, []],

  ["EP-2", "Electiva Profesional II", 3, 9, []],
  ["EP-3", "Electiva Profesional III", 3, 9, []],
  ["750032C", "Innovación y Emprendimiento Empresarial", 3, 9, ["750031C"]],
  ["750038C", "Trabajo de Grado I", 2, 9, ["750036C"]],
  ["750040C", "Diseño de Contenido para Interfaces de Usuario", 3, 9, []],

  ["EP-4", "Electiva Profesional IV", 3, 10, []],
  ["750039C", "Trabajo de Grado II", 6, 10, ["750038C"]],
];

const NOTAS = {
  "750038C": "Requiere certificar nivel B1 de inglés (MCER) para matricular Trabajo de Grado I.",
  "EC-1": "Electiva complementaria (EC). Se elige de la oferta de la universidad.",
  "EC-2": "Electiva complementaria (EC). Se elige de la oferta de la universidad.",
  "EP-1": "Electiva profesional (EP). Sus prerrequisitos dependen de la electiva elegida.",
  "EP-2": "Electiva profesional (EP). Sus prerrequisitos dependen de la electiva elegida.",
  "EP-3": "Electiva profesional (EP). Sus prerrequisitos dependen de la electiva elegida.",
  "EP-4": "Electiva profesional (EP). Sus prerrequisitos dependen de la electiva elegida.",
};

// Docentes y asignaturas tomados del horario de clases de la sede (archivo de la universidad).
const DOCENTES = [
  ["Mateo Echeverry Correa", ["750012C", "750015C", "750020C"]],
  ["Carlos Andrés Delgado Saavedra", ["750013C", "750017C", "750023C"]],
  ["Kevin Steven Victoria Ospina", ["750009C", "750021C", "750012C"]],
  ["Alvaro Hernando Salazar Victoria", ["750027C", "750031C", "750037C"]],
  ["Luis Germán Toro Pareja", ["750004C", "750005C"]],
  ["Mauricio López Benítez", ["750006C", "750008C"]],
  ["Joshua David Triana Madrid", ["750014C", "750022C"]],
  ["Héctor Fabio Ocampo Arbeláez", ["750025C"]],
  ["Juan Pablo Pinillos Reina", ["750018C"]],
  ["Miguel Ángel Askar Rodríguez", ["750026C", "750020C"]],
  ["José Luis Unás Gómez", ["750024C", "750046C"]],
  ["Luis Jair de la Cruz Basante", ["111021C", "111038C"]],
];

export function buildSeed() {
  const programs = [{ id: PROGRAMA, code: "3743", name: "Ingeniería de Sistemas (Resolución 047 de 2020)", campus: "Tuluá" }];
  const subjects = MALLA_3743.map(([code, name, credits], i) => ({ id: id("b0000001", i + 1), code, name, credits, description: NOTAS[code] ?? null }));
  const byCode = Object.fromEntries(subjects.map((s) => [s.code, s.id]));
  const curriculum = MALLA_3743.map(([code, , , semester]) => ({ program_id: PROGRAMA, subject_id: byCode[code], semester }));
  const prerequisites = MALLA_3743.flatMap(([code, , , , reqs]) => reqs.map((r) => ({ subject_id: byCode[code], prerequisite_id: byCode[r] })));

  const professors = DOCENTES.map(([full_name], i) => ({ id: id("c0000001", i + 1), full_name, department: "Escuela de Ingeniería de Sistemas y Computación" }));
  const professor_subjects = DOCENTES.flatMap(([, codes], i) => [...new Set(codes)].map((c) => ({ professor_id: professors[i].id, subject_id: byCode[c] })));

  // Sedes de Univalle en Tuluá. Direcciones dadas por el equipo; coordenadas de los puntos
  // "Universidad del Valle - Sede Tuluá …" de OpenStreetMap (verificadas contra esas direcciones).
  const campuses = [
    { id: id("d0000001", 1), name: "Sede Príncipe", address: "Carrera 22 con Calle 42, barrio Nuevo Príncipe, Tuluá", latitude: 4.0717312, longitude: -76.2032286 },
    { id: id("d0000001", 2), name: "Sede Villa Campestre", address: "Calle 43 No. 43-33, barrio Villa Campestre, Tuluá (sede principal)", latitude: 4.0704816, longitude: -76.1902236 },
    { id: id("d0000001", 3), name: "Sede Victoria", address: "Carrera 35 No. 33-60, barrio Victoria, Tuluá", latitude: 4.0769526, longitude: -76.1920468 },
  ];
  const salon = (n, campus, room_code) => ({ id: id("e0000001", n), campus_id: campuses[campus].id, building: null, room_code, latitude: null, longitude: null });
  const classrooms = [
    ...["Salón 1", "Salón 2", "Salón 4", "Salón 5", "Salón 6", "Salón 7", "Salón 9", "Salón 10", "Salón 11", "Salón 12", "Sala de Sistemas 1", "Sala de Sistemas 2", "Sala de Sistemas 3", "Sala de Sistemas 4"].map((r, i) => salon(i + 1, 0, r)),
    salon(20, 1, "Salón 1"),
    salon(21, 1, "Sala de Sistemas 1"),
    salon(22, 1, "Laboratorio de Electrónica"),
    salon(23, 1, "Coliseo"),
    salon(30, 2, "Salón 1"),
  ];
  return { programs, subjects, curriculum, prerequisites, professors, professor_subjects, campuses, classrooms, byCode };
}

const q = (v) => (v === null || v === undefined ? "null" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

// Convierte los datos en INSERTs para supabase/seed.sql
export function seedSql() {
  const d = buildSeed();
  const ins = (tabla, filas) =>
    filas.length
      ? `insert into public.${tabla} (${Object.keys(filas[0]).join(", ")}) values\n` +
        filas.map((f) => `  (${Object.values(f).map(q).join(", ")})`).join(",\n") +
        "\non conflict do nothing;\n"
      : "";
  return [
    "-- Generado por scripts/make-seed.mjs desde src/services/seedData.js. NO editar a mano.",
    "-- Malla real 3743 (Resolución 047/2020) y sedes de Univalle Tuluá con su dirección.",
    ins("academic_programs", d.programs),
    ins("subjects", d.subjects),
    ins("curriculum_subjects", d.curriculum),
    ins("subject_prerequisites", d.prerequisites),
    ins("professors", d.professors),
    ins("professor_subjects", d.professor_subjects),
    ins("campuses", d.campuses),
    ins("classrooms", d.classrooms),
  ].join("\n");
}
