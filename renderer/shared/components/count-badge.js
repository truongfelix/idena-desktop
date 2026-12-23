/* eslint-disable react/prop-types */
import {Flex, Badge} from '@chakra-ui/react'

export function CountBadge(props) {
  return (
    <Flex
      as={Badge}
      align="center"
      justify="center"
      bg="blue.solid"
      color="white"
      fontSize={8}
      fontWeight={700}
      rounded={4}
      px={1}
      h={4}
      minW={4}
      {...props}
    />
  )
}
