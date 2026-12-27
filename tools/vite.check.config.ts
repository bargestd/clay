// The server npm run check starts for itself (tools/check.mjs): the game with no hot reload, so what other sessions change does
// not load a page again in the middle of a check. Every package the pages ask for is named here and made ready before the
// first page opens: one found later is made ready then, and the page that asked is told its other packages are out of date.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

const three = ['controls/OrbitControls', 'controls/TransformControls', 'environments/RoomEnvironment', 'exporters/GLTFExporter', 'libs/lil-gui.module.min', 'lines/LineMaterial', 'lines/LineSegments2',
  'lines/LineSegmentsGeometry', 'loaders/GLTFLoader', 'loaders/KTX2Loader', 'objects/Sky', 'utils/BufferGeometryUtils'].map((f) => `three/examples/jsm/${f}.js`);

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-check',
  server: { hmr: false },
  optimizeDeps: { include: ['three', ...three, 'three/addons/lights/SunLight.js', 'three/addons/lights/SunLightShadow.js', '@xyflow/react', 'earcut', 'lucide-react', 'n8ao', 'postprocessing', 'react', 'react-dom',
    'react-dom/client', 'react-dom/server', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'zustand', 'zustand/react/shallow'] },
}));
