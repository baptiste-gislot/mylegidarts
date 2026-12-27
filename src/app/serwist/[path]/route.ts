import { createSerwistRoute } from '@serwist/turbopack'

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: 'src/app/sw.ts',
    useNativeEsbuild: true,
    // Three.js (600 Ko) ne sert qu'au kiosque : il se charge à l'usage, au lieu
    // d'être mis en cache d'avance sur tous les téléphones.
    maximumFileSizeToCacheInBytes: 500_000,
  },
)
