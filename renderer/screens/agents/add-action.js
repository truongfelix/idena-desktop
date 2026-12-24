/* eslint-disable react/prop-types */
import * as React from 'react'
import {Box, Flex, Heading, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {SecondaryButton} from '../../shared/components/button'
import {AREAS, areaNames, heldBy, heldText} from './catalog'
import {FlipStarts} from './flip-starts'

/** The actions the agent does not have, by area, each with what it is for and Add. `rows`: those already shown. */
export function AddAction({agent, agents, catalog, rows, onAdd, onFlipStart}) {
  const {t} = useTranslation()
  const [isOpen, setIsOpen] = React.useState(rows.length === 0)
  const names = areaNames(t)
  const left = catalog.filter((entry) => !rows.includes(entry))
  if (!left.length) return null
  // What goes with what it does already comes first.
  const used = (area) => rows.some((entry) => entry.area === area)
  const areas = [...AREAS.filter(used), ...AREAS.filter((a) => !used(a))]
  return (
    <Stack spacing={5}>
      <Flex>
        <SecondaryButton
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? t('Close') : t('Add an action')}
        </SecondaryButton>
      </Flex>
      {isOpen &&
        areas.map((area) => {
          const inArea = left.filter((entry) => entry.area === area)
          if (!inArea.length) return null
          return (
            <Stack key={area} spacing={3} as="section" aria-label={names[area]}>
              <Heading as="h4" fontSize="md" fontWeight={500}>
                {names[area]}
              </Heading>
              {area === 'flips' && (
                <FlipStarts catalog={catalog} onPick={onFlipStart} />
              )}
              {inArea.map((entry) => {
                const holder = heldBy(entry.id, agent, agents)
                return (
                  <Flex key={entry.id} gap={4} justify="space-between">
                    <Box minW={0}>
                      <Text>{entry.label}</Text>
                      <Text fontSize="sm" color="muted" noOfLines={2}>
                        {holder ? heldText(entry.id, holder, t) : entry.info}
                      </Text>
                    </Box>
                    <SecondaryButton
                      size="sm"
                      flexShrink={0}
                      aria-label={t('Add {{action}}', {action: entry.label})}
                      isDisabled={Boolean(holder)}
                      onClick={() => onAdd(entry)}
                    >
                      {t('Add')}
                    </SecondaryButton>
                  </Flex>
                )
              })}
            </Stack>
          )
        })}
    </Stack>
  )
}
