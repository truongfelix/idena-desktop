/* eslint-disable react/prop-types */
import {Flex, Text} from '@chakra-ui/react'

// minW: a FillCenter beside the sidebar shrinks with a narrow window instead of pushing the row wider (B-178).
export function FillCenter(props) {
  return (
    <Flex
      direction="column"
      flex={1}
      minW={0}
      align="center"
      justify="center"
      {...props}
    />
  )
}

export function FillPlaceholder(props) {
  return (
    <Flex direction="column" flex={1} align="center" justify="center">
      <Text color="muted" {...props} />
    </Flex>
  )
}
