/* eslint-disable react/prop-types */
import React from 'react'
import {
  Button as ChakraButton,
  IconButton as ChakraIconButton,
  Button,
} from '@chakra-ui/react'
import {rem} from '../theme'
import {InfoIcon} from './icons'

const BaseButton = React.forwardRef((props, ref) => (
  <ChakraButton
    ref={ref}
    fontWeight={500}
    h={8}
    px={4}
    py="3/2"
    rounded="md"
    _disabled={{
      bg: 'gray.300',
      color: 'muted',
    }}
    {...props}
  />
))
BaseButton.displayName = 'BaseButton'

export const PrimaryButton = React.forwardRef((props, ref) => (
  <Button ref={ref} variant="primary" {...props} />
))
PrimaryButton.displayName = 'PrimaryButton'

// eslint-disable-next-line react/display-name
export const SecondaryButton = React.forwardRef((props, ref) => (
  <Button ref={ref} variant="secondary" {...props} />
))

// eslint-disable-next-line react/display-name
export const IconButton2 = React.forwardRef(({icon, ...props}, ref) => (
  <ChakraButton
    ref={ref}
    variant="ghost"
    colorScheme="blue"
    fontWeight={500}
    alignItems="center"
    justifyContent="flex-start"
    // A label longer than the button (some languages) goes on a second line.
    h="auto"
    minH="8"
    whiteSpace="normal"
    textAlign="left"
    px="2"
    leftIcon={React.cloneElement(icon, {boxSize: '5'})}
    {...props}
  />
))

export const InfoButton = React.forwardRef((props, ref) => (
  <ChakraIconButton
    ref={ref}
    icon={<InfoIcon />}
    color="brandBlue.500"
    bg="unset"
    fontSize={rem(20)}
    minW={5}
    w={5}
    h={5}
    _active={{
      bg: 'unset',
    }}
    _hover={{
      bg: 'unset',
    }}
    _focus={{
      outline: 'none',
    }}
    {...props}
  />
))
InfoButton.displayName = 'InfoButton'

export const OutlineButton = React.forwardRef((props, ref) => (
  <Button
    ref={ref}
    bg="unset"
    borderColor="gray.100"
    borderWidth="1px"
    borderRadius="lg"
    fontWeight={500}
    px={4}
    h={8}
    _hover={{
      bg: 'gray.50',
    }}
    _active={{
      bg: 'gray.50',
    }}
    _disabled={{
      bg: 'gray.50',
    }}
    {...props}
  />
))

OutlineButton.displayName = 'OutlineButton'
