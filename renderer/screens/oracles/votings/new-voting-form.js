/* eslint-disable react/prop-types */
import {
  Flex,
  Heading,
  Stack,
  FormControl,
  FormLabel,
  Radio,
  Text,
  Box,
  Divider,
  IconButton,
  RadioGroup,
  HStack,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useActor} from '@xstate/react'
import {Input, Tooltip} from '../../../shared/components/components'
import {CrossSmallIcon} from '../../../shared/components/icons'
import {OracleFormHelperText} from './drawer-parts'
import {VotingSkeleton} from './components'
import {humanizeDuration} from './utils'
import {BlockInput} from './number-inputs'

export function VotingInlineFormControl({
  htmlFor,
  label,
  tooltip,
  children,
  ...props
}) {
  return (
    <FormControl display="inline-flex" {...props}>
      {tooltip ? (
        <FormLabel htmlFor={htmlFor} color="muted" py={2} minW={32} w={32}>
          <Tooltip label={tooltip} placement="top" zIndex="tooltip">
            <Text
              as="span"
              borderBottomStyle="dotted"
              borderBottomWidth="1px"
              borderBottomColor="muted"
              cursor="help"
            >
              {label}
            </Text>
          </Tooltip>
        </FormLabel>
      ) : (
        <FormLabel htmlFor={htmlFor} color="muted" py={2} minW={32} w={32}>
          {label}
        </FormLabel>
      )}
      <Box w="md">{children}</Box>
    </FormControl>
  )
}

export function VotingOptionInput({
  isLast,
  isDisabled,
  onAddOption,
  onRemoveOption,
  ...props
}) {
  const {t} = useTranslation()
  return (
    <>
      <Flex align="center" justify="space-between">
        <Stack isInline spacing={1} flex={1}>
          <Flex h={6} w={6} align="center" justify="center">
            <Box bg="muted" borderRadius="full" h={1} w={1} />
          </Flex>
          <Input
            border="none"
            px={0}
            h="auto"
            _focus={null}
            _placeholder={{
              color: 'muted',
            }}
            onFocus={() => {
              if (isLast) onAddOption()
            }}
            {...props}
          />
        </Stack>
        <IconButton
          aria-label={t('Remove')}
          icon={<CrossSmallIcon />}
          isDisabled={isDisabled}
          bg="unset"
          color="muted"
          fontSize={20}
          w={5}
          minW={5}
          h={5}
          p={0}
          _hover={{
            bg: 'gray.50',
          }}
          _focus={{
            bg: 'gray.50',
          }}
          onClick={onRemoveOption}
        />
      </Flex>
      {!isLast && <Divider borderBottomColor="gray.300" mx={-1} />}
    </>
  )
}

export function NewVotingFormSkeleton() {
  return (
    <Stack spacing={3} my={8} w="xl">
      {Array.from({length: 6}).map((_, idx) => (
        <VotingSkeleton h={idx === 1 ? 32 : 8} key={idx} />
      ))}
    </Stack>
  )
}

export function NewOracleFormHelperText(props) {
  return <OracleFormHelperText fontSize="sm" {...props} />
}

export function NewVotingFormSubtitle(props) {
  return <Heading as="h2" fontSize="md" fontWeight="bold" mt={4} {...props} />
}

export function PresetFormControl({tooltip, children, ...props}) {
  return (
    <VotingInlineFormControl tooltip={tooltip} {...props}>
      <Stack flex={1}>{children}</Stack>
    </VotingInlineFormControl>
  )
}

export function PresetFormControlOption(props) {
  return (
    <Box borderColor="gray.300" borderWidth={1} borderRadius="md" px="3" py="2">
      <Radio {...props} />
    </Box>
  )
}

export function PresetFormControlInputBox(props) {
  return <Box {...props} />
}

export function PresetFormControlHelperText(props) {
  return <NewOracleFormHelperText textAlign="right" {...props} />
}

export function VotingDurationInput({
  id,
  value,
  presets,
  tooltip,
  service,
  ...props
}) {
  const {t} = useTranslation()

  const [, send] = useActor(service)

  return (
    <PresetFormControl tooltip={tooltip} {...props}>
      <RadioGroup
        value={String(value)}
        // eslint-disable-next-line no-shadow
        onChange={(value) => {
          send({type: 'CHANGE', id, value})
        }}
      >
        <HStack spacing="3">
          {presets.map(({label, value: presetValue}) => (
            <PresetFormControlOption
              key={presetValue}
              value={String(presetValue)}
            >
              {label}
            </PresetFormControlOption>
          ))}
        </HStack>
      </RadioGroup>
      <PresetFormControlInputBox>
        <BlockInput
          id={id}
          value={value}
          onChange={({target}) => {
            send({
              type: 'CHANGE',
              id,
              value: Number(target.value),
            })
          }}
        />
        <PresetFormControlHelperText>
          {t('About {{duration}}', {
            duration: humanizeDuration(value),
          })}
        </PresetFormControlHelperText>
      </PresetFormControlInputBox>
    </PresetFormControl>
  )
}
