/* eslint-disable react/prop-types */
import React from 'react'
import {Box, Flex, Image} from '@chakra-ui/react'
import {Status} from './sidebar/node-status'
import {Navbar} from './sidebar/nav'
import {ActionPanel} from './sidebar/action-panel'
import {Version} from './sidebar/version'

export default function Sidebar({
  isForkAvailable,
  didActivateFork,
  didRejectFork,
  onResetForkVoting,
}) {
  return (
    <Flex
      as="section"
      direction="column"
      justify="space-between"
      bg="panel"
      color="white"
      px={4}
      py={2}
      h="100vh"
      w={200}
      minW={200}
      zIndex={2}
      position="relative"
      overflowX="hidden"
      // Zoomed in, the sidebar is taller than the window: it scrolls instead of hiding its bottom.
      overflowY="auto"
      sx={{scrollbarWidth: 'thin'}}
    >
      <Flex direction="column" align="flex-start" flexShrink={0}>
        <Status />
        <Logo />
        <Navbar />
        <ActionPanel />
      </Flex>
      <Box flexShrink={0} mt={4}>
        <Version
          isForkAvailable={isForkAvailable}
          didActivateFork={didActivateFork}
          didRejectFork={didRejectFork}
          onResetForkVoting={onResetForkVoting}
        />
      </Box>
    </Flex>
  )
}

export function Logo() {
  return (
    <Image src="/static/logo.svg" alt="Idena logo" w="14" my="8" mx="auto" />
  )
}
