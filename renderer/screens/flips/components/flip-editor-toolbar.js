/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {Box, Flex, Stack, IconButton, Button} from '@chakra-ui/react'
import {Tooltip, VDivider} from '../../../shared/components/components'
import {rem} from '../../../shared/theme'

export const colorPickerColor = (color) =>
  color.includes('ffffff') ? 'rgb(210 212 217)' : `#${color}`

export function Brushes({brush, onChange}) {
  const brushes = [4, 12, 20, 28, 36]
  return (
    <Stack spacing={2} align="center">
      {brushes.map((b, i) => (
        <Flex
          key={b}
          align="center"
          justify="center"
          bg={brush === b ? 'gray.50' : 'none'}
          borderRadius="sm"
          boxSize={6}
          onClick={() => onChange(b)}
        >
          <Box
            bg="brandGray.500"
            borderRadius="full"
            boxSize={rem((i + 1) * 2)}
          />
        </Flex>
      ))}
    </Stack>
  )
}

export function ArrowHint({hint, leftHanded}) {
  return (
    <Box position="relative">
      <Box position="absolute" bottom="76px" zIndex={90}>
        {leftHanded && (
          <div>
            <Box
              borderColor="blue.500"
              borderLeftWidth={2}
              borderTopWidth={2}
              minW={6}
              minH={10}
            />
            <Box
              borderWidth={6}
              borderBottom="none"
              borderColor="transparent"
              borderTopColor="blue.500"
              w={0}
              h={0}
              position="absolute"
              left="-5px"
            />
            <Box
              color="muted"
              fontWeight={400}
              minW={75}
              position="absolute"
              left="30px"
              top="-25px"
            >
              {hint}
            </Box>
          </div>
        )}

        {!leftHanded && (
          <Box>
            <Box
              borderColor="blue.500"
              borderRightWidth={2}
              borderTopWidth={2}
              minW={6}
              minH={10}
            />
            <Box
              borderWidth={6}
              borderBottom="none"
              borderColor="transparent"
              borderTopColor="blue.500"
              position="absolute"
              right={-1}
              w={0}
              h={0}
            />
            <Box
              color="muted"
              fontWeight={400}
              w="52px"
              minW="52px"
              position="absolute"
              left="-58px"
              top="-25px"
            >
              {hint}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  )
}

export function ApplyChangesBottomPanel({label, onDone, onCancel}) {
  const {t} = useTranslation()
  return (
    <Flex justify="space-between" align="center" fontWeight={500} mt={3} px={3}>
      {label}
      <Stack isInline align="center">
        <DrawingToolbarButton onClick={onCancel}>
          {t('Cancel')}
        </DrawingToolbarButton>
        <VDivider h={5} />
        <DrawingToolbarButton fontWeight={600} onClick={onDone}>
          {t('Done')}
        </DrawingToolbarButton>
      </Stack>
    </Flex>
  )
}

export function FlipEditorIcon({tooltip, isActive, isDisabled, mr, ...props}) {
  const icon = (
    <IconButton
      aria-label={tooltip}
      isDisabled={isDisabled}
      bg={isActive ? 'gray.50' : 'unset'}
      color={isActive ? 'brandBlue.500' : 'unset'}
      fontSize={20}
      size="6"
      rounded="md"
      p="0.5"
      _hover={{color: isDisabled ? 'inherit' : 'brandBlue.500'}}
      _active={{bg: 'transparent'}}
      {...props}
    />
  )
  return (
    <Box mr={mr}>
      <Tooltip label={tooltip} shouldWrapChildren>
        {icon}
      </Tooltip>
    </Box>
  )
}

function DrawingToolbarButton(props) {
  return (
    <Button
      variant="link"
      colorScheme="blue"
      fontWeight={500}
      _hover={null}
      _active={null}
      {...props}
    />
  )
}
