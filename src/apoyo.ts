/*
  Enlace para apoyar el proyecto: un solo enlace de pago (https://…) donde cada quien escribe su monto.
  Mientras falte, el sitio público no muestra nada de esto; el borrador lo enseña como prueba, sin cobrar.
*/
export const APOYO = { url: '', donde: 'Stripe' };
export const APOYO_LISTO = APOYO.url.startsWith('https://');
