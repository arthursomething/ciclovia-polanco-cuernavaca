/*
  Enlaces para apoyar el proyecto. Cada monto lleva su propio enlace de pago (https://…).
  Mientras falte alguno, el sitio público no muestra nada de esto; el borrador lo enseña como prueba, sin cobrar.
*/
export const APOYOS: { monto: string; url: string }[] = [
  { monto: '$50', url: '' },
  { monto: '$100', url: '' },
  { monto: '$200', url: '' },
];
export const APOYO_LISTO = APOYOS.every((a) => a.url.startsWith('https://'));
