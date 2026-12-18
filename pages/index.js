import { useState } from 'react'
import {
  Box,
  Button,
  ButtonGroup,
  Grid,
  Heading,
  HStack,
  Icon,
  Link,
  Text,
  Tooltip,
  useColorMode
} from '@chakra-ui/react'
import Layout from '../components/layouts/article'
import { IoLogoGithub, IoMailUnread, IoFlask } from 'react-icons/io5'
import { SiGooglescholar } from 'react-icons/si'
import Scene from '../components/scene'
import SplatView from '../components/splat-view'
import Publications from '../components/publications'

const SERIF = "'Source Serif 4', serif"
const EMAIL = 'youngsun.choi@yonsei.ac.kr'
const LINKS = [
  [IoLogoGithub, 'GitHub', 'https://github.com/laphisboy'],
  [SiGooglescholar, 'Scholar', 'https://scholar.google.com/citations?user=I1-37BoAAAAJ'],
  [IoFlask, 'VILAB', 'https://vilab.yonsei.ac.kr/']
]
const linkStyle = { color: 'accent', fontSize: 'sm', fontWeight: 'medium', display: 'inline-flex', alignItems: 'center', gap: 1.5 }

const Home = () => {
  const { colorMode } = useColorMode()
  const [is2d, set2d] = useState(true)
  const size = { base: '190px', md: '250px' }

  const [copied, setCopied] = useState(false)
  const copyEmail = () => {
    navigator.clipboard.writeText(EMAIL)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Layout>
      <Box maxW="768px" mx="auto" pt={{ base: 4, md: 14 }} sx={{ 'h1,h3,h4': { fontFamily: SERIF, fontWeight: 600 } }}>
        <Grid
          templateColumns={{ base: '1fr', md: '320px 1fr' }}
          gap={8}
          alignItems="center"
          sx={{ '.voxel-scene': { width: { base: '240px', md: '320px' }, height: { base: '240px', md: '320px' }, margin: '0 auto' } }}
        >
          <Box>
            <Box position="relative">
              {/* 3D mounts on click so it starts at the 2D pose: splat in light mode, mesh (with the mouse) in dark mode */}
              {is2d
                ? <Box className="voxel-scene" />
                : colorMode === 'light'
                  ? <Box position="relative" top={{ base: '-41px', md: '-54px' }} left={{ base: '1px', md: '2px' }}><SplatView url="/splat/portrait.ply" /></Box>  // principal point of the 2D photo
                  : <Scene zoom={1.6} />}
              {/* CSS-based switch so the static HTML shows the right image before hydration */}
              {is2d && [['/images/real_portrait_1536.png', 'block', 'none'], ['/images/mesh_portrait.png', 'none', 'block']].map(([src, light, dark]) => (
                <Box key={src} as="img" src={src} alt="Young Sun Choi" position="absolute" top="50%" left="50%"
                  transform="translate(-50%, -50%)" w={size} h={size} borderRadius="full" objectFit="cover"
                  display={light} _dark={{ display: dark }} />
              ))}
            </Box>
            <ButtonGroup size="xs" isAttached variant="outline" colorScheme="teal" display="flex" justifyContent="center" mt={2}>
              <Button isActive={!is2d} onClick={() => set2d(false)}>3D</Button>
              <Button isActive={is2d} onClick={() => set2d(true)}>2D</Button>
            </ButtonGroup>
          </Box>

          <Box>
            <Heading as="h1" id="hero-name" fontSize={{ base: '4xl', md: '5xl' }} lineHeight="1.1">Young Sun Choi</Heading>
            <Text color="textMuted" mt={2}>Ph.D. Student, Visual Intelligence Lab, Yonsei University</Text>
            <Text lineHeight="1.75" mt={5}>
              I am a Ph.D. student at Yonsei University, interested in 3D Computer Vision.
              My research is driven by the goal of enhancing reconstruction quality and developing 3D models more practical for real-world applications.
              I am always open to exploring creative challenges and collaborations.
              Please feel free to contact me!
            </Text>
            <HStack spacing={5} wrap="wrap" mt={5}>
              <Tooltip label={copied ? 'Copied' : EMAIL} closeOnClick={false} hasArrow placement="top" fontSize="xs" fontWeight="normal" px={2.5} py={1} borderRadius="md">
                <Link as="button" onClick={copyEmail} {...linkStyle}><Icon as={IoMailUnread} />Email</Link>
              </Tooltip>
              {LINKS.map(([I, label, href]) => (
                <Link key={label} href={href} isExternal {...linkStyle}><Icon as={I} />{label}</Link>
              ))}
            </HStack>
          </Box>
        </Grid>

        <Heading as="h3" fontSize="2xl" mt={14} mb={1}>Publications</Heading>
        <Publications />
      </Box>
    </Layout>
  )
}

export default Home
