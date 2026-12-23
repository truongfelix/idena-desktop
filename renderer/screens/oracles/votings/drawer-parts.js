/* eslint-disable react/prop-types */
import {
  Flex,
  Heading,
  Stack,
  FormControl,
  FormLabel,
  FormHelperText,
} from '@chakra-ui/react'
import {
  DrawerHeader,
  DrawerBody,
  SmallText,
} from '../../../shared/components/components'

export function OracleDrawerHeader({
  icon: DrawerIcon,
  colorScheme = 'blue',
  children,
  ...props
}) {
  return (
    <DrawerHeader mb={8} {...props}>
      <Flex
        align="center"
        justify="center"
        bg={`${colorScheme}.012`}
        h={12}
        w={12}
        rounded="xl"
      >
        <DrawerIcon w="6" h="6" color={`${colorScheme}.500`} />
      </Flex>
      <Heading
        color="brandGray.500"
        fontSize="lg"
        fontWeight={500}
        lineHeight="base"
        mt={4}
      >
        {children}
      </Heading>
    </DrawerHeader>
  )
}

export function OracleDrawerBody(props) {
  return (
    <DrawerBody>
      <Stack spacing={5} {...props} />
    </DrawerBody>
  )
}

export function OracleFormControl({label, children, ...props}) {
  return (
    <FormControl {...props}>
      <FormLabel color="brandGray.500" mb={2}>
        {label}
      </FormLabel>
      {children}
    </FormControl>
  )
}

export function OracleFormHelper({label, value, ...props}) {
  return (
    <Flex justify="space-between" {...props}>
      <OracleFormHelperText>{label}</OracleFormHelperText>
      <OracleFormHelperValue>{value}</OracleFormHelperValue>
    </Flex>
  )
}

export function OracleFormHelperText(props) {
  return <FormHelperText color="muted" fontSize="md" {...props} />
}

export function OracleFormHelperValue(props) {
  return <FormHelperText color="gray.500" fontSize="md" {...props} />
}

export function OracleFormHelperSmall({label, value, ...props}) {
  return (
    <Flex {...props}>
      <SmallText w="24">{label}</SmallText>
      <SmallText color="gray.500">{value}</SmallText>
    </Flex>
  )
}
