# Hojalu

[English](README.en.md)

¿Tienes un libro en PDF hecho con fotos, como los que salen de CamScanner? Puedes leerlo, pero no copiar ni una frase, porque cada página es una imagen. Hojalu lee esas fotos y te da el texto para copiarlo, corregirlo o pasarlo a Word.

Funciona en el navegador del móvil o del ordenador, y el PDF nunca sale de tu equipo. Si el PDF ya trae texto, también sirve: lo copia y lo limpia.

**[Abrir Hojalu](https://egobmz.github.io/Hojalu/)**

![Cuatro pantallas en el móvil: portada, lectura en marcha, texto extraído de una página y opciones para exportar](docs/pantallas.png)

## Qué hace

- **Copia el texto de los PDF normales.** Si la página ya lo trae, lo aprovecha al instante.
- **Lee las páginas escaneadas.** Quita sombras, endereza las líneas que se curvan junto al lomo y reconoce el texto en español e inglés.
- **Limpia el resultado.** Une las palabras cortadas a final de línea, rehace los párrafos y quita encabezados, números de página y marcas de agua del escáner.
- **Señala sus dudas.** Marca las páginas en las que puede faltar texto o hay palabras poco claras, explica el motivo y enseña ese trozo de la foto para que lo confirmes o lo corrijas.
- **Guarda tus libros.** Aparecen al principio de la portada, en «Tus libros», para continuar o borrarlos. Si recargas la página sin querer, vuelves al mismo libro.
- **Conserva las fotos.** Recorta las fotos e ilustraciones de cada página, sin ampliarlas, y las coloca en su sitio. Puedes guardarlas sueltas.
- **Exporta** a Word o Markdown, con fotos, o a texto.
- **Se adapta a ti.** Modo claro y oscuro, en español e inglés.
- **Funciona sin conexión.** Se instala como una app y, tras una descarga de unos 12 MB, lee sin internet.

No hay cuentas ni servidor: el libro, el texto y tus correcciones se guardan solo en tu navegador.

## Qué puedes esperar

- **Precisión:** en tres páginas fotografiadas de un libro en inglés, comparadas con una transcripción a mano, falló en 5 de 720 palabras. Depende mucho de la calidad de la foto.
- **Velocidad:** un libro de 276 páginas tardó unos 5 minutos en un portátil. Un móvil tarda más.
- **Límites:** solo abre archivos PDF, no imágenes sueltas ni PDF con contraseña. Una foto con los bordes blancos y sin marco puede salir algo recortada. No está pensado para escritura a mano, tablas ni páginas a varias columnas.

## Ejecutarlo en tu equipo

Necesitas Node.js 22.13 o posterior de la rama 22, o las versiones 24 o 26.

```sh
git clone https://github.com/EgoBMZ/Hojalu.git
cd Hojalu
npm install
npm run dev
```

| Comando | Para qué sirve |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Pruebas automáticas |
| `npm run lint` | Revisión del código |
| `npm run build` | Comprueba los tipos y genera `dist/` |
| `npm run preview` | Sirve `dist/`, con instalación y modo sin conexión |

Cada cambio en `main` se comprueba y se publica solo en GitHub Pages (`.github/workflows/publicar.yml`). Para publicarlo en otro sitio, sube `dist/` a cualquier hosting estático con HTTPS. También funciona dentro de una subcarpeta, como en GitHub Pages.

## Cómo contribuir

Se agradecen los avisos de fallos, las ideas y los cambios de código. No hace falta programar: un buen ejemplo de una página que se lee mal ya ayuda mucho.

### Avisar de un fallo

Abre un *issue* e incluye:

1. Qué hiciste, qué esperabas y qué ocurrió.
2. El dispositivo, el navegador y su versión.
3. Si el texto salió mal, el fragmento obtenido y lo que dice la página.

No adjuntes libros con derechos de autor. Basta con un recorte de las líneas que fallan o una página de dominio público.

### Proponer un cambio

1. Si es un cambio grande, abre antes un *issue* para acordar el enfoque.
2. Haz un *fork* y crea una rama.
3. Si cambias la limpieza o la lectura, añade una prueba con el caso que arreglas.
4. Comprueba que todo pasa: `npm test && npm run lint && npm run build`.
5. Abre un *pull request* que explique el problema y cómo lo probaste. Si cambia la interfaz, añade una captura en móvil.

### Condiciones para el código que aportas

Conservas los derechos sobre tu código. Al abrir un *pull request*, declaras que puedes aportarlo y:

- lo publicas con la licencia AGPL-3.0 del proyecto;
- das a EgoBMZ permiso perpetuo, mundial, gratuito e irrevocable para usarlo, modificarlo, distribuirlo y ofrecerlo también con otras licencias, incluidas las comerciales.

Confírmalo con esta frase en tu primer *pull request*: «Acepto las condiciones de contribución de Hojalu».

### Principios del proyecto

- **Privacidad:** nada del usuario sale del navegador. No se aceptan analíticas, CDN ni servicios externos.
- **Primero el móvil:** todo debe poder hacerse con el pulgar en una pantalla de 360 px.
- **Animaciones ligeras:** se animan sobre todo posición, escala y opacidad, y se respeta la opción «reducir movimiento».
- **Texto fiel:** ante la duda, es mejor marcar una página para revisar que inventar palabras.

### Por dónde empezar

- Añadir un idioma de lectura.
- Mejorar la lectura de fotos oscuras, borrosas o muy curvadas.
- Probarlo en móviles distintos y contar cómo va.

## Cómo funciona por dentro

Está hecho con React, TypeScript y Vite. [PDF.js](https://mozilla.github.io/pdf.js/) abre el PDF y [Tesseract.js](https://github.com/naptha/tesseract.js) reconoce el texto.

1. **Detección** (`pdf.ts`, `hasUsableText` en `clean.ts`): las páginas que son una foto pasan siempre a OCR, aunque el escáner les pusiera texto. En las demás se copia el texto si tiene más de 50 caracteres reales y cubre lo que se ve.
2. **Imagen** (`preprocess.ts`): se dibuja a 3000 px de lado mayor, se pasa a grises y se divide por el brillo local del papel para borrar sombras.
3. **Enderezado** (`dewarp.ts`): sigue la curva de las líneas desde el centro hacia los márgenes y la deshace. Es lo que más mejora la lectura junto al lomo.
4. **OCR** (`ocr.ts`, `coverage.ts`): lee varias páginas a la vez, entre 1 y 4 según el dispositivo. Busca los trozos sin reconocer y los relee; si aún falta texto, prueba otros ajustes y combina las mejores líneas.
5. **Limpieza** (`clean.ts`): actúa sobre las líneas originales guardadas, así que cambiar las reglas no obliga a repetir el OCR.
6. **Dudas** (`findGaps` en `coverage.ts`, `review.ts`): busca en la foto letras que no estén en el texto y contrasta las palabras leídas con poca confianza con el resto del libro. Si una palabra sale más veces, se da por buena.
7. **Fotos** (`pictures.ts`): busca manchas grandes en las dos direcciones que no sean sombras del borde. Se guarda solo su posición y se recortan del PDF al mostrarlas o exportarlas.
8. **Progreso** (`session.ts`, `db.ts`): cada página se guarda en IndexedDB al terminar, junto con una copia del PDF.

### Estructura

```text
src/
├── lib/              motor: PDF, imagen, OCR, limpieza, guardado y exportación
├── components/home/  portada
├── components/book/  lector, tira de páginas, ajustes y exportación
├── components/ui/    piezas compartidas
├── styles/           colores y estilos
├── site.ts           nombre, repositorio y autor
└── sw.js             service worker para el modo sin conexión
vite.config.ts        copia los motores a public/vendor y genera dist/sw.js
```

### Textos de la web

La web está en español e inglés. Cada texto se escribe en los dos idiomas en el mismo sitio, con `t('español', 'English')` de `src/lib/i18n.ts`.

### Añadir un idioma de lectura

1. Instala `@tesseract.js-data/<código>`.
2. Añade el código a la lista de `vite.config.ts`.
3. Añádelo al tipo `Language` en `src/lib/types.ts`.
4. Añádelo al selector en `src/components/book/Setup.tsx`.

### Detalles que conviene saber

- Si mejoras la lectura, sube `READER_VERSION` en `session.ts`. Las páginas guardadas se vuelven a leer al abrir el libro, salvo las corregidas a mano.
- El modo sin conexión no existe en `npm run dev`. Usa `npm run build && npm run preview`.
- El motor de lectura tiene su propia caché, que solo cambia si cambian sus archivos. Una versión nueva de la app no obliga a descargarlo otra vez.
- Las pestañas abiertas se avisan entre sí (`tabs.ts`): el avance se ve en todas y solo una lee cada libro.
- Las versiones nuevas esperan a que el usuario pulse «Actualizar» o cierre la app, para no cortar una lectura.

## Licencia

Copyright © 2026 EgoBMZ.

Hojalu es software libre con licencia [GNU AGPL-3.0](LICENSE), solo en su versión 3. Puedes usarlo, estudiarlo, modificarlo y compartirlo, también con fines comerciales. Si distribuyes una versión modificada, o la ofreces a otras personas a través de internet, debes darles su código fuente con esta misma licencia. Se ofrece sin ninguna garantía.

¿Necesitas usarlo sin esas condiciones? Se puede acordar una licencia comercial: abre un *issue* para iniciar la conversación, sin incluir datos privados.

El texto que extraes de tus libros no queda afectado por esta licencia.

Usa software de otros autores con sus propias licencias: PDF.js, Tesseract.js y wasm-feature-detect (Apache 2.0); React, Vite, Framer Motion y fflate (MIT); y las letras Outfit y Literata (SIL OFL 1.1).
