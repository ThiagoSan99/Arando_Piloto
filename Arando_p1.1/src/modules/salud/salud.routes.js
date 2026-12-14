export const rutasSalud = [
  {
    patron: /^\/api\/salud\/?$/,
    publica: true,
    async atender({ servicios }) {
      await servicios.verificar();
      return { estado: 'disponible' };
    },
  },
];
