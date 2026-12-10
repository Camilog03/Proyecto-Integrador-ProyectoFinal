# UniMetas — Proyecto Final (Proyecto Integrador I)

UniMetas es una aplicación web para estudiantes de **Ingeniería de Sistemas (programa 3743) de la Universidad del Valle, sede Tuluá**. Reúne en un solo lugar la malla curricular, el horario de clases, la ubicación de los salones, materiales de estudio, reseñas de docentes y cuadernos digitales.

**App publicada:** https://unimetas.unimetas-uv.workers.dev

[![Pruebas](https://github.com/Camilog03/Proyecto-Integrador-ProyectoFinal/actions/workflows/pruebas.yml/badge.svg?branch=develop)](https://github.com/Camilog03/Proyecto-Integrador-ProyectoFinal/actions/workflows/pruebas.yml)

## Contenido del repositorio

| Ruta | Qué es |
|---|---|
| `Proyecto final.pdf` | Enunciado del proyecto final. |
| `Taller - Arquitectura de la información.pdf` | Taller de arquitectura de la información. |
| `Malla 047 (10 semestres - Completa - 2026).png` | Malla oficial (Resolución 047 de 2020) usada para cargar la malla de la app. |
| `Horario de Clases 10-Dec-2026(1).xlsx` | Horario exportado del portal; es el formato que cada estudiante sube en *Mi horario*. |
| `Unimetas_App/` | Código de la aplicación. Guía de desarrollo en [Unimetas_App/README.md](Unimetas_App/README.md). |

## Funcionalidades

**Estudiante**
- **Mi malla:** las 50 asignaturas (154 créditos) por semestre, con prerrequisitos. Se marca cada materia como pendiente, en curso o aprobada, una por una o **varias a la vez**. Una materia queda bloqueada si le faltan prerrequisitos.
- **Mi horario:** se sube el Excel (.xlsx) del portal, se elige un grupo por materia y la app avisa los cruces. Cada clase enlaza a *Ubicación*.
- **Ubicación:** mapa con las sedes Villa Campestre (principal), Príncipe y Victoria, y las clases del día.
- **Materiales y reseñas:** se comparten archivos y se califica a los docentes. Todo pasa por moderación antes de publicarse.
- **Tus Apuntes** (plan Premium): cuadernos con lapicero, resaltador y borrador.
- **Plan Premium:** 30 días, pagados con tarjeta (Wompi) o por llave Bre-B con comprobante. Mientras el plan está activo no se puede volver a pagar.
- Español e inglés, tema claro y oscuro, instalable en el celular (PWA).

**Administrador**
- Métricas agregadas, catálogo (malla, docentes, sedes), moderación de materiales y reseñas, y revisión de pagos Bre-B.
- No ve horarios, apuntes ni el avance de los estudiantes.

## Cómo está construida

```mermaid
flowchart LR
  U[Navegador / celular] -->|HTML, JS, CSS| CF[Cloudflare Workers<br/>archivos estáticos]
  U -->|Auth, datos, archivos| SB[(Supabase<br/>Auth · Postgres con RLS · Storage)]
  U -->|pago con tarjeta| W[Wompi Web Checkout]
  U -->|pide el pago| EF1[Edge Function<br/>wompi-checkout]
  EF1 --> SB
  W -->|evento firmado| EF2[Edge Function<br/>wompi-webhook]
  EF2 --> SB
```

- **Frontend:** Vite + JavaScript sin framework, publicado como sitio estático en Cloudflare.
- **Backend:** Supabase. La seguridad está en la base de datos, con permisos por fila (RLS) y por columna; no hay servidor propio.
- **Pagos:** Wompi (en modo de pruebas) a través de dos Edge Functions de Supabase.

## Documentación

| Documento | Para qué |
|---|---|
| [Guía de desarrollo](Unimetas_App/README.md) | Instalar, correr en modo demo o con Supabase, scripts y estructura del código. |
| [Arquitectura](Unimetas_App/docs/ARQUITECTURA.md) | Componentes, flujo de datos y decisiones técnicas. |
| [Base de datos](Unimetas_App/docs/BASE_DE_DATOS.md) | Tablas, reglas de seguridad (RLS), funciones y archivos. |
| [Despliegue](Unimetas_App/docs/DESPLIEGUE.md) | Supabase + Cloudflare + Wompi, paso a paso, y solución de problemas. |
| [Pagos](Unimetas_App/docs/PAGOS.md) | Pago con tarjeta (Wompi) y Bre-B. |
| [Administración](Unimetas_App/docs/ADMINISTRACION.md) | Crear el administrador y operar la app día a día. |
| [Pruebas](Unimetas_App/docs/PRUEBAS.md) | Qué se prueba, cómo correrlo y qué falta verificar. |
