/* eslint-disable react/prop-types */
import React from 'react'
import {Stack, HStack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {calculateTargetParamWeight} from './utils'

export function AdOfferTargetingTooltip({ad}) {
  const {t} = useTranslation()

  const isTargeted = React.useMemo(
    () =>
      Object.values({
        language: ad.language,
        os: ad.os,
        age: ad.age,
        stake: ad.stake,
      }).some(Boolean),
    [ad]
  )

  return isTargeted ? (
    <Stack>
      <AdOfferTargetingTooltipItem
        label={t('Language')}
        value={ad.language || t('Any')}
        coefficient={calculateTargetParamWeight(ad.language, 22)}
      />
      <AdOfferTargetingTooltipItem
        label={t('OS')}
        value={ad.os || t('Any')}
        coefficient={calculateTargetParamWeight(ad.os, 5)}
      />
      <AdOfferTargetingTooltipItem
        label={t('Age')}
        value={ad.age || t('Any')}
        coefficient={1}
      />
      <AdOfferTargetingTooltipItem
        label={t('Stake')}
        value={ad.stake || t('Any')}
        coefficient={1}
      />
    </Stack>
  ) : (
    <Stack>
      <AdOfferTargetingTooltipItem
        label={t('Language')}
        value="Any"
        coefficient={1}
      />
      <AdOfferTargetingTooltipItem
        label={t('OS')}
        value="Any"
        coefficient={1}
      />
      <AdOfferTargetingTooltipItem
        label={t('Age')}
        value="Any"
        coefficient={1}
      />
      <AdOfferTargetingTooltipItem
        label={t('Stake')}
        value="Any"
        coefficient={1}
      />
    </Stack>
  )
}

function AdOfferTargetingTooltipItem({label, value, coefficient}) {
  return (
    <HStack>
      <Text color="muted" w="16">
        {label}
      </Text>
      <Text w="14">{value}</Text>
      <Text>x{coefficient}</Text>
    </HStack>
  )
}
