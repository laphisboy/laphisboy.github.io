import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { Box, Spinner } from '@chakra-ui/react'

// Camera follows the training rig: orbit radius 2.7 around the origin, eye level, turntable only.
const RADIUS = 2.7
const FOV = 67.2                                   // training front camera as the 2D photo shows it (250px photo in a 320px box)
const dist = k => 0.5 + (RADIUS - 0.5) / k      // camera distance for face size k (k = 1: the 2D photo)

const SplatView = ({ url, w, h }) => {
  const ref = useRef()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let stop = false
    let cleanup = () => {}
    import('@sparkjsdev/spark').then(({ SparkRenderer, SplatMesh }) => {
      if (stop) return
      const renderer = new THREE.WebGLRenderer({ alpha: true })
      renderer.setPixelRatio(window.devicePixelRatio)
      renderer.setSize(el.clientWidth, el.clientHeight)
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const spark = new SparkRenderer({ renderer, blurAmount: 0.3, preBlurAmount: 0 })   // trained with gsplat "antialiased"
      scene.add(spark)
      const splat = new SplatMesh({ url })
      splat.rotation.x = -Math.PI / 2                  // data is z-up
      scene.add(splat)
      splat.initialized.then(() => !stop && setLoading(false))

      const camera = new THREE.PerspectiveCamera(FOV, el.clientWidth / el.clientHeight, 0.01, 100)
      camera.position.set(0, 0, dist(1))
      const controls = new OrbitControls(camera, renderer.domElement)
      controls.minPolarAngle = controls.maxPolarAngle = Math.PI / 2
      controls.enablePan = false
      controls.minDistance = dist(1.44)
      controls.maxDistance = dist(0.56)
      controls.autoRotate = true
      controls.autoRotateSpeed = 0.6

      renderer.setAnimationLoop(() => {
        controls.update()
        renderer.render(scene, camera)
      })
      const onResize = () => {
        renderer.setSize(el.clientWidth, el.clientHeight)
        camera.aspect = el.clientWidth / el.clientHeight
        camera.updateProjectionMatrix()
      }
      window.addEventListener('resize', onResize)
      cleanup = () => {
        window.removeEventListener('resize', onResize)
        renderer.setAnimationLoop(null)
        controls.dispose()
        splat.dispose()
        spark.dispose()
        renderer.domElement.remove()
        renderer.dispose()
        renderer.forceContextLoss()   // free the WebGL context now; 3D remounts on every click
      }
    })
    return () => {
      stop = true
      cleanup()
    }
  }, [url])

  return (
    <Box ref={ref} className="voxel-scene" m="auto" w={w} h={h} position="relative">
      {loading && <Spinner size="xl" position="absolute" left="50%" top="50%" ml="-20px" mt="-20px" color="teal.400" />}
    </Box>
  )
}

export default SplatView
