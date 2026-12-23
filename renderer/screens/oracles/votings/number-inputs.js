/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {
  Input,
  ChainedInputGroup,
  ChainedInputAddon,
} from '../../../shared/components/components'
import {clampValue} from '../../../shared/utils/utils'

export function DnaInput(props) {
  const {isDisabled} = props

  return (
    <ChainedInputGroup>
      <ChainedNumberInput min={0} {...props} />
      <ChainedInputAddon isDisabled={isDisabled}>iDNA</ChainedInputAddon>
    </ChainedInputGroup>
  )
}

export function PercentInput(props) {
  const {isDisabled} = props

  return (
    <ChainedInputGroup>
      <ChainedNumberInput
        min={0}
        max={100}
        step={1}
        preventInvalidInput
        {...props}
      />
      <ChainedInputAddon isDisabled={isDisabled}>%</ChainedInputAddon>
    </ChainedInputGroup>
  )
}

export function BlockInput(props) {
  const {t} = useTranslation()

  const {isDisabled} = props

  return (
    <ChainedInputGroup>
      <ChainedNumberInput
        min={0}
        max={157000000}
        step={1}
        preventInvalidInput
        {...props}
      />
      <ChainedInputAddon isDisabled={isDisabled}>
        {t('Blocks')}
      </ChainedInputAddon>
    </ChainedInputGroup>
  )
}

export function NumberInput({
  min,
  max = Number.MAX_VALUE,
  preventInvalidInput = false,
  onChange,
  onClamp,
  ...props
}) {
  return (
    <Input
      type="number"
      min={min}
      max={max}
      onBlur={({target}) => {
        const {id, value} = target
        if (!target.checkValidity()) {
          const clampedValue = clampValue(min, max, Number(value))
          onChange({
            target: {
              id,
              value: clampedValue,
            },
          })
          if (onClamp) onClamp(clampedValue)
        }
      }}
      onChange={(e) => {
        if (preventInvalidInput) {
          if (e.target.checkValidity()) onChange(e)
          // eslint-disable-next-line no-unused-expressions
        } else onChange?.(e)
      }}
      {...props}
    />
  )
}

export function ChainedNumberInput(props) {
  const {isDisabled, bg, _hover} = props

  const borderRightColor = isDisabled ? 'gray.50' : bg

  return (
    <NumberInput
      borderRightColor={borderRightColor}
      borderTopRightRadius={0}
      borderBottomRightRadius={0}
      _hover={{
        borderRightColor,
        ..._hover,
      }}
      {...props}
    />
  )
}
