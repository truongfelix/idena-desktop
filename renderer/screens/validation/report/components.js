/* eslint-disable react/prop-types */
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Box,
  CloseButton,
  Flex,
  Icon,
  IconButton,
  Skeleton,
  Stack,
  Stat,
  StatLabel,
  StatNumber,
  Text,
  useTheme,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {SmallText, TextLink} from '../../../shared/components/components'
import {
  ChevronRightIcon,
  SendOutIcon,
  TimerIcon,
  TwitterIcon,
} from '../../../shared/components/icons'
import {TableCol} from '../../../shared/components/table'
import {toLocaleDna, toPercent} from '../../../shared/utils/utils'
import {useValidationReportSummary} from './hooks'
import {ValidationResult, ValidationSummaryStatus} from './types'

// Title and explanation when the node has no summary to show.
export function validationSummaryStatusText(t, status) {
  switch (status) {
    case ValidationSummaryStatus.NotRecorded:
      return [
        t('Your node has no result for this validation'),
        t(
          'The node records the validations it goes through. It was not running or not synchronized during this one.'
        ),
      ]
    case ValidationSummaryStatus.NotParticipated:
      return [
        t('This account did not take part in this validation'),
        t('It had no identity that could be validated.'),
      ]
    case ValidationSummaryStatus.ValidationFailed:
      return [
        t('Nobody was validated in this validation'),
        t('Identities stay as they were and no rewards were paid.'),
      ]
    case ValidationSummaryStatus.Unavailable:
      return [
        t('Your node cannot show validation results'),
        t('A node that records them is needed (community build node).'),
      ]
    default:
      return ['', '']
  }
}

export function ValidationReportSummary({onClose}) {
  const {t, i18n} = useTranslation()

  const {colors} = useTheme()

  const {
    status,
    isValidated,
    lastValidationScore,
    totalScore,
    earnings,
    earningsScore,
    totalMissedReward,
    validationResult,
    isLoading,
  } = useValidationReportSummary()

  const isRecorded = status === ValidationSummaryStatus.Recorded
  const [statusTitle, statusDescription] = validationSummaryStatusText(
    t,
    status
  )

  const {
    short: {score: shortScore},
  } = lastValidationScore

  const dna = toLocaleDna(i18n.language, {maximumFractionDigits: 3})

  return (
    <Alert
      variant="top-accent"
      bg="surface"
      borderTopColor={
        // eslint-disable-next-line no-nested-ternary
        isLoading
          ? 'transparent'
          : // eslint-disable-next-line no-nested-ternary
          !isRecorded
          ? 'orange.500'
          : // eslint-disable-next-line no-nested-ternary
          isValidated
          ? validationResult === ValidationResult.Penalty
            ? 'orange.500'
            : 'green.500'
          : 'red.500'
      }
      borderRadius="md"
      boxShadow="0 3px 12px 0 rgba(83, 86, 92, 0.1), 0 2px 3px 0 rgba(83, 86, 92, 0.2)"
      px="8"
      pt="6"
      pb="6"
    >
      <CloseButton
        w={6}
        h={6}
        pos="absolute"
        top={3}
        right={3}
        onClick={onClose}
      />
      <Stack spacing={6} w="full">
        <Skeleton
          isLoaded={!isLoading}
          startColor={colors.gray[50]}
          endColor={colors.gray[300]}
          alignSelf="start"
        >
          <AlertTitle fontSize="lg" fontWeight={500}>
            {(() => {
              if (!isRecorded) return statusTitle
              switch (validationResult) {
                case ValidationResult.Success:
                  return t('Successfully validated')
                case ValidationResult.Penalty:
                  return t('Validated')
                case ValidationResult.LateSubmission:
                case ValidationResult.WrongAnswers:
                case ValidationResult.MissedValidation:
                case ValidationResult.Fail:
                  return t('Validation failed')
                default:
                  return ''
              }
            })()}
          </AlertTitle>
        </Skeleton>
        {!isLoading && !isRecorded && (
          <AlertDescription>
            <Text color="muted">{statusDescription}</Text>
          </AlertDescription>
        )}
        <AlertDescription display={isRecorded || isLoading ? 'block' : 'none'}>
          <Stack spacing={10}>
            <Flex justify="space-between" px={2}>
              <ValidationReportGauge>
                <ValidationReportGaugeBox>
                  {isValidated ? (
                    <ValidationReportGaugeBar
                      value={(totalScore ?? 0) * 100 || 2}
                      color={
                        // eslint-disable-next-line no-nested-ternary
                        totalScore <= 0.75
                          ? colors.red[500]
                          : totalScore <= 0.9
                          ? colors.orange[500]
                          : colors.green[500]
                      }
                    />
                  ) : (
                    <ValidationReportGaugeBar
                      value={shortScore || 2}
                      color={colors.red[500]}
                    />
                  )}
                  <ValidationReportGaugeIcon as={TimerIcon} />
                </ValidationReportGaugeBox>
                <ValidationReportGaugeStat>
                  {isValidated ? (
                    <ValidationReportGaugeStatValue>
                      {toPercent(totalScore) ?? '–'}
                    </ValidationReportGaugeStatValue>
                  ) : (
                    <ValidationReportGaugeStatValue color="red.text">
                      {t('Failed')}
                    </ValidationReportGaugeStatValue>
                  )}
                  <ValidationReportGaugeStatLabel>
                    {[
                      ValidationResult.Success,
                      ValidationResult.Penalty,
                    ].includes(validationResult) && t('Score')}
                    {validationResult === ValidationResult.LateSubmission &&
                      t('Late submission')}
                    {validationResult === ValidationResult.MissedValidation &&
                      t('Missed validation')}
                    {validationResult === ValidationResult.WrongAnswers &&
                      t('Wrong answers')}
                  </ValidationReportGaugeStatLabel>
                </ValidationReportGaugeStat>
              </ValidationReportGauge>
              <ValidationReportGauge>
                <ValidationReportGaugeBox>
                  {isValidated ? (
                    <ValidationReportGaugeBar
                      value={earningsScore * 100 || 2}
                      color={
                        // eslint-disable-next-line no-nested-ternary
                        earningsScore <= 0.5
                          ? colors.red[500]
                          : earningsScore <= 0.75
                          ? colors.orange[500]
                          : colors.green[500]
                      }
                    />
                  ) : (
                    <ValidationReportGaugeBar
                      value={2}
                      color={colors.red[500]}
                    />
                  )}
                  <ValidationReportGaugeIcon as={SendOutIcon} />
                </ValidationReportGaugeBox>
                <ValidationReportGaugeStat>
                  <Skeleton
                    isLoaded={!isLoading}
                    startColor={colors.gray[50]}
                    endColor={colors.gray[300]}
                  >
                    {validationResult === ValidationResult.Success ? (
                      <ValidationReportGaugeStatValue>
                        {dna(earnings)}
                      </ValidationReportGaugeStatValue>
                    ) : (
                      <ValidationReportGaugeStatValue color="red.text">
                        {dna(totalMissedReward)}
                      </ValidationReportGaugeStatValue>
                    )}
                  </Skeleton>
                  <ValidationReportGaugeStatLabel>
                    {t('Earnings')}
                  </ValidationReportGaugeStatLabel>
                </ValidationReportGaugeStat>
              </ValidationReportGauge>
            </Flex>
            <Flex justify="space-between">
              <Box>
                <TextLink
                  href="/validation/report"
                  fontWeight={500}
                  display="inline-block"
                >
                  <Stack isInline spacing={0} align="center">
                    <Text as="span">{t('More details')}</Text>
                    <ChevronRightIcon boxSize="4" />
                  </Stack>
                </TextLink>
              </Box>
              <Stack isInline color="muted">
                <IconButton
                  icon={<TwitterIcon />}
                  size="xs"
                  variant="ghost"
                  color="blue.500"
                  fontSize={20}
                  _hover={{bg: 'blue.50'}}
                  onClick={() => {
                    global.openExternal(`
                    https://twitter.com/intent/tweet?text=${encodeURIComponent(
                      `I've earned ${earnings.toLocaleString(i18n.language, {
                        maximumFractionDigits: 3,
                      })} $IDNA`
                    )}&url=https://idena.io/join-idena&hashtags=Idena,ubi,blockchain,mining
                  `)
                  }}
                />
              </Stack>
            </Flex>
          </Stack>
        </AlertDescription>
      </Stack>
    </Alert>
  )
}

export function ValidationReportGauge(props) {
  return <Stack spacing={0} align="center" {...props} />
}

export function ValidationReportGaugeBox(props) {
  return <Box h={103} position="relative" {...props} />
}

export function ValidationReportGaugeStat(props) {
  return (
    <Flex
      direction="column"
      justifyContent="space-between"
      alignItems="center"
      w="100%"
      {...props}
    />
  )
}

export function ValidationReportGaugeStatLabel(props) {
  return (
    <Text
      color="muted"
      textAlign="center"
      fontSize="mdx"
      fontWeight={500}
      {...props}
    />
  )
}

export function ValidationReportGaugeStatValue(props) {
  return <Box fontSize="lg" fontWeight={500} {...props} />
}

export function ValidationReportGaugeBar({value, bg, color}) {
  const {colors} = useTheme()

  const radius = 84
  const innerRadius = 80
  const circumference = innerRadius * 2 * Math.PI
  const angle = 205

  const arc = circumference * (angle / 360)
  const dashArray = `${arc} ${circumference}`
  const transform = `rotate(${
    180 - Math.max(angle - 180, 0) / 2
  }, ${radius}, ${radius})`

  const percentNormalized = Math.min(Math.max(value, 0), 100)
  const offset = arc - (percentNormalized / 100) * arc

  return (
    <svg
      viewBox={`0 0 ${radius * 2} ${radius * 2}`}
      width={radius * 2}
      height={radius * 2}
    >
      <circle
        cx={radius}
        cy={radius}
        fill="transparent"
        r={innerRadius}
        stroke={bg || colors.gray[50]}
        strokeWidth={4}
        strokeDasharray={dashArray}
        strokeLinecap="round"
        transform={transform}
      />
      <circle
        cx={radius}
        cy={radius}
        fill="transparent"
        r={innerRadius}
        stroke={color}
        strokeWidth={4}
        strokeDasharray={dashArray}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={transform}
      />
    </svg>
  )
}

export function ValidationReportGaugeIcon({
  bg = 'gray.50',
  color = 'muted',
  as,
  ...props
}) {
  return (
    <Box
      bg={bg}
      p="10px"
      borderRadius="lg"
      pos="absolute"
      bottom={4}
      left="50%"
      transform="translateX(-50%)"
      {...props}
    >
      <Icon as={as} boxSize="5" color={color} />
    </Box>
  )
}

export function ValidationReportBlockOverview(props) {
  return <Box flex={1} bg="gray.50" borderRadius="md" p={10} {...props} />
}

export function ValidationReportStat({label, value, ...props}) {
  return (
    <Stat pr={0} {...props}>
      <StatLabel color="muted" fontSize="md" fontWeight={400}>
        {label}
      </StatLabel>
      <StatNumber fontSize="md" fontWeight={500}>
        {value}
      </StatNumber>
    </Stat>
  )
}

export function ValidationReportColumn(props) {
  return <Box as={TableCol} fontWeight={500} {...props} />
}

export function ValidationReportCategoryLabel({label, description, ...props}) {
  return (
    <Box fontWeight={500} {...props}>
      {label}
      <SmallText>{description}</SmallText>
    </Box>
  )
}

export function TableValidationDesc({
  validationResult,
  missedValidationReward,
  t,
}) {
  return validationResult === ValidationResult.Penalty ? (
    <TableDescText color="red.text">
      {t('Your flips were reported.')}
    </TableDescText>
  ) : (
    <TableDescText color={missedValidationReward > 0 ? 'red.text' : ''}>
      {missedValidationReward > 0
        ? t('Attend every validation to get a higher reward')
        : t(`Great job! You have earned maximum reward`)}
    </TableDescText>
  )
}

export function TableDescText(props) {
  return <Text fontSize={['base', 'md']} {...props} />
}
