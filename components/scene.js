import { useState, useEffect, useRef, useCallback } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { DragControls } from 'three/examples/jsm/controls/DragControls'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment'
import { Box, Spinner } from '@chakra-ui/react'

// Material tuning. The GLB bakes lighting into Baked_BaseColor and leaves
// metallicFactor at the glTF default of 1.0, so it renders fully metallic.
// mipmaps: false stops the GPU averaging across the atlas's many small UV
// islands (what makes skin bleed onto hair); costs some shimmer when rotating.
const MAT = {
  metalness: 0.0,
  roughness: 1.0,
  envIntensity: 0.15,
  dropRoughnessMap: true,
  dropNormalMap: true,
  mipmaps: false,
  tint: [1.662, 1.443, 1.125]   // linear RGB multiplier so the lit mesh matches the 2D image's colors
}
const LIGHT = { ambient: 0.02, key: 150, rim: 0.3, fill: 0.6, keyPos: [13, 8, -15] }   // keyPos: camera space (right, up, back); subject ~20 ahead

// Logo position on the shirt, as fractions of the portrait's bbox. +x = viewer's right.
const CHEST = { x: 0.30, y: -0.42, z: 0.46 }
const CHEST_SCALE = 0.18
const SNAP_DISTANCE = 2.5

function tuneMaterials(obj, maxAnisotropy) {
  obj.traverse(o => {
    if (!o.isMesh || !o.material) return
    o.castShadow = o.receiveShadow = true
    const m = o.material
    m.color.setRGB(...MAT.tint)
    m.metalness = MAT.metalness
    m.metalnessMap = null
    m.roughness = MAT.roughness
    m.envMapIntensity = MAT.envIntensity
    if (MAT.dropRoughnessMap) m.roughnessMap = null
    if (MAT.dropNormalMap) m.normalMap = null
    for (const t of [m.map, m.normalMap, m.roughnessMap]) {
      if (!t) continue
      t.anisotropy = maxAnisotropy
      if (!MAT.mipmaps) {
        t.generateMipmaps = false
        t.minFilter = THREE.LinearFilter
      }
      t.needsUpdate = true
    }
    m.needsUpdate = true
  })
}

function fit(obj, height) {
  const box = new THREE.Box3().setFromObject(obj)
  const size = box.getSize(new THREE.Vector3())
  const centre = box.getCenter(new THREE.Vector3())
  obj.position.sub(centre)
  const wrap = new THREE.Group()
  wrap.add(obj)
  wrap.scale.setScalar(height / size.y)
  wrap.userData.extent = size.clone().multiplyScalar(height / size.y)
  return wrap
}

const Scene = ({ zoom = 1 }) => {
  const refContainer = useRef()
  const [loading, setLoading] = useState(true)
  const refRenderer = useRef()

  const handleWindowResize = useCallback(() => {
    const { current: renderer } = refRenderer
    const { current: container } = refContainer
    if (container && renderer) {
      renderer.setSize(container.clientWidth, container.clientHeight)
    }
  }, [])

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    const { current: container } = refContainer
    if (!container) return

    const scW = container.clientWidth
    const scH = container.clientHeight

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.setSize(scW, scH)
    container.appendChild(renderer.domElement)
    refRenderer.current = renderer

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = MAT.envIntensity   // three >= r163 ignores material.envMapIntensity for scene.environment

    scene.add(new THREE.AmbientLight(0xffffff, LIGHT.ambient))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const key = new THREE.SpotLight(0xffffff, LIGHT.key, 0, 0.6, 0.9)   // soft-edged studio light that casts shadows
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.far = 40
    key.shadow.bias = -0.0003
    key.shadow.normalBias = 0.02
    const rim = new THREE.DirectionalLight(0xffffff, LIGHT.rim)
    rim.position.set(-6, 4, -8)
    scene.add(rim)

    const VIEW = { az: -4, el: 10, y: 0.05, zoom: 1.0 }   // start view matches the 2D image (mesh_portrait.png)
    const target = new THREE.Vector3(0, 3 + VIEW.y, 0)
    const initialCameraPosition = new THREE.Vector3(
      20 * Math.sin(VIEW.az * Math.PI / 180),
      target.y + 20 * Math.tan(VIEW.el * Math.PI / 180),
      20 * Math.cos(VIEW.az * Math.PI / 180)
    )
    const scale = scH * 0.007 + 4.8
    const camera = new THREE.OrthographicCamera(-scale, scale, scale, -scale, 0.01, 50000)
    camera.zoom = zoom * VIEW.zoom
    camera.updateProjectionMatrix()
    camera.position.copy(initialCameraPosition)
    camera.lookAt(target)
    key.position.set(...LIGHT.keyPos)   // key light rides with the camera: front, upper right
    key.target.position.set(0, 0, -20)
    camera.add(key, key.target)
    const fill = new THREE.DirectionalLight(0xffffff, LIGHT.fill)   // shadowless front fill, also rides with the camera
    fill.position.set(0, 3, 0)
    fill.target.position.set(0, 0, -20)
    camera.add(fill, fill.target)
    scene.add(camera)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.2
    controls.target = target
    // turntable only: keep the initial elevation, no pan, zoom 0.5x..1.3x
    controls.minPolarAngle = controls.maxPolarAngle = Math.atan2(20, initialCameraPosition.y - target.y)
    controls.enablePan = false
    controls.minZoom = zoom * 0.5
    controls.maxZoom = zoom * 1.3

    let portrait = null
    let mouse = null
    let dragControls = null
    let attached = false
    let snap = 0
    let hovering = false
    let req = null

    const loader = new GLTFLoader()
    const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej))

    const onMouseMove = event => {
      if (!mouse || attached) return
      const rect = renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      )
      const ray = new THREE.Raycaster()
      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObject(mouse, true).length > 0
      if (hit !== hovering) {
        hovering = hit
        document.body.style.cursor = hit ? 'grab' : 'default'
      }
    }

    Promise.all([load('/mesh/portrait_v2.glb'), load('/mesh/mouse.glb')])
      .then(([p, m]) => {
        const maxAniso = renderer.capabilities.getMaxAnisotropy()
        tuneMaterials(p.scene, maxAniso)
        tuneMaterials(m.scene, maxAniso)
        portrait = fit(p.scene, 5)
        portrait.position.set(0, 3, 0)
        scene.add(portrait)

        mouse = fit(m.scene, 1.4)
        mouse.position.set(4.5 / Math.sqrt(zoom), 1.6, 0)
        scene.add(mouse)

        dragControls = new DragControls([mouse], camera, renderer.domElement)
        dragControls.addEventListener('dragstart', () => {
          controls.enabled = false
          document.body.style.cursor = 'grabbing'
        })
        dragControls.addEventListener('dragend', () => {
          controls.enabled = true
          document.body.style.cursor = 'default'
          const flat = mouse.position.clone().setY(portrait.position.y)
          if (!attached && flat.distanceTo(portrait.position) < SNAP_DISTANCE) {
            attached = true
            dragControls.enabled = false
            portrait.worldToLocal(mouse.position)
            mouse.quaternion.identity()
            portrait.add(mouse)
          }
        })

        renderer.domElement.addEventListener('mousemove', onMouseMove)
        setLoading(false)
      })
      .catch(err => {
        console.error('mesh load failed', err)
        setLoading(false)
      })

    const chestTarget = new THREE.Vector3()
    const startPos = new THREE.Vector3()
    let startScale = 1
    let captured = false

    const animate = () => {
      req = requestAnimationFrame(animate)
      controls.update()

      if (portrait) portrait.rotation.y += 0.0004

      if (mouse && !attached) {
        mouse.rotation.y += 0.001
        if (!hovering) {
          mouse.scale.setScalar(
            (mouse.userData.base ||= mouse.scale.x) * (1 + Math.sin(Date.now() * 0.003) * 0.04)
          )
        }
      }

      if (attached && snap < 1) {
        if (!captured) {
          const e = portrait.userData.extent
          chestTarget.set(
            (CHEST.x * e.x) / portrait.scale.x,
            (CHEST.y * e.y) / portrait.scale.y,
            (CHEST.z * e.z) / portrait.scale.z
          )
          startPos.copy(mouse.position)
          startScale = mouse.scale.x
          captured = true
        }
        snap = Math.min(1, snap + 0.03)
        const t = 1 - Math.pow(1 - snap, 3)
        mouse.position.lerpVectors(startPos, chestTarget, t)
        mouse.scale.setScalar(startScale + (CHEST_SCALE / portrait.scale.x - startScale) * t)
      }

      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(req)
      renderer.domElement.removeEventListener('mousemove', onMouseMove)
      pmrem.dispose()
      if (dragControls) dragControls.dispose()
      controls.dispose()
      renderer.domElement.remove()
      renderer.dispose()
      renderer.forceContextLoss()   // free the WebGL context now; 3D remounts on every click
    }
  }, [])

  useEffect(() => {
    window.addEventListener('resize', handleWindowResize, false)
    return () => window.removeEventListener('resize', handleWindowResize, false)
  }, [handleWindowResize])

  return (
    <Box
      ref={refContainer}
      className="voxel-scene"
      m="auto"
      mt={['-20px', '-60px', '-120px']}
      mb={['-40px', '-140px', '-200px']}
      w={[210, 360, 600]}
      h={[210, 360, 600]}
      position="relative"
    >
      {loading && (
        <Spinner size="xl" position="absolute" left="50%" top="50%" ml="-20px" mt="-20px" color="teal.400" />
      )}
    </Box>
  )
}

export default Scene
