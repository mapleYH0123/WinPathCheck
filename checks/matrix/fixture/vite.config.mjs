export default {
  build: {
    lib: { entry: 'main.mjs', formats: ['cjs'], fileName: () => 'bundle.cjs' },
  },
};
