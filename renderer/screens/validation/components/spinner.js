/* eslint-disable react/prop-types */
import {Spinner as SpinnerPrimitive} from '@chakra-ui/react'

export function Spinner(props) {
  return (
    <SpinnerPrimitive
      speed="1.2s"
      thickness="4px"
      color="blue.500"
      {...props}
    />
  )
}
