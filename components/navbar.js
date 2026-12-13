import { Box, Flex, IconButton, useColorMode } from '@chakra-ui/react'
import { SunIcon, MoonIcon } from '@chakra-ui/icons'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'

const MotionBox = motion(Box)

const Navbar = () => {
  const { colorMode, toggleColorMode } = useColorMode()
  const [showName, setShowName] = useState(useRouter().pathname !== '/')

  // On pages with a big hero name, show the navbar name only once it scrolls out of view.
  useEffect(() => {
    const hero = document.getElementById('hero-name')
    if (!hero) return
    const io = new IntersectionObserver(([e]) => setShowName(!e.isIntersecting), { rootMargin: '-64px 0px 0px 0px' })
    io.observe(hero)
    return () => io.disconnect()
  }, [])

  return (
    <MotionBox
      initial={{ y: -100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5 }}
      bg="navBg"
      px={4}
      position="fixed"
      top={0}
      width="100%"
      zIndex={1000}
    >
      <Box maxW="container.md" mx="auto">
        <Flex h={16} alignItems={'center'} justifyContent={'space-between'}>
          <Link href="/">
            <Box fontWeight="bold" cursor="pointer" opacity={showName ? 1 : 0} pointerEvents={showName ? 'auto' : 'none'} transition="opacity 0.3s">Young Sun Choi</Box>
          </Link>

          <IconButton
            size={'md'}
            variant="ghost"
            icon={colorMode === 'light' ? <MoonIcon /> : <SunIcon />}
            aria-label={`Switch to ${colorMode === 'light' ? 'night' : 'day'} mode`}
            onClick={toggleColorMode}
          />
        </Flex>
      </Box>
    </MotionBox>
  )
}

export default Navbar
