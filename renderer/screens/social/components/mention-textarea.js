/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, HStack, Stack, Text, Textarea} from '@chakra-ui/react'
import {mentionAt, offeredNames, withMention} from '../mentions'
import {shownNames} from '../profiles'
import {useSocial} from '../provider'
import {IdentityLabel} from './identity'
import {PersonAvatar} from './profile-public'
import {STRONG} from './theme'

/**
 * A text box that offers the claimed names while an "@" is typed: the arrows choose one, Enter, Tab or a click writes
 * it, Escape closes the list. `first`: the addresses offered before the others; `above`: the list opens over the box.
 */
// eslint-disable-next-line react/display-name
export const MentionTextarea = React.forwardRef(
  (
    {value, onValue, onKeyDown, first = [], above = false, ...props},
    outerRef
  ) => {
    const {t} = useTranslation()
    const {me, people, profiles} = useSocial()
    const ref = React.useRef()
    React.useImperativeHandle(outerRef, () => ref.current)
    const listId = `names-${React.useId()}`
    const [caret, setCaret] = React.useState(null)
    const [chosen, setChosen] = React.useState(0)
    // The place of an "@" whose list was closed.
    const [closedAt, setClosedAt] = React.useState(null)

    const mention = caret === null ? null : mentionAt(value, caret)
    const query = mention?.query ?? null
    const firstKey = first.join()
    const offered = React.useMemo(() => {
      if (query === null) return []
      const claimed = {...shownNames(profiles)}
      delete claimed[me]
      const followed = Object.values(people)
        .filter((one) => one.following)
        .map(({address}) => address)
      return offeredNames(query, claimed, [...firstKey.split(','), ...followed])
    }, [firstKey, me, people, profiles, query])
    const isOpen = offered.length > 0 && mention.from !== closedAt
    React.useEffect(() => setChosen(0), [query])
    React.useEffect(() => {
      if (!mention) setClosedAt(null)
    }, [mention])

    // The caret goes after the name once the box holds it.
    const nextCaret = React.useRef(null)
    React.useLayoutEffect(() => {
      if (nextCaret.current === null) return
      ref.current.setSelectionRange(nextCaret.current, nextCaret.current)
      nextCaret.current = null
    }, [value])
    const write = ({name}) => {
      const next = withMention(value, caret, mention, name)
      if (props.maxLength && next.text.length > props.maxLength) return
      nextCaret.current = next.caret
      setCaret(next.caret)
      onValue(next.text)
    }
    const readCaret = ({target}) =>
      setCaret(
        target.selectionStart === target.selectionEnd
          ? target.selectionStart
          : null
      )

    return (
      <Box position="relative" w="full">
        <Textarea
          ref={ref}
          value={value}
          aria-autocomplete="list"
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={isOpen ? `${listId}-${chosen}` : undefined}
          onChange={(e) => {
            readCaret(e)
            onValue(e.target.value)
          }}
          onSelect={readCaret}
          onBlur={() => setCaret(null)}
          onKeyDown={(e) => {
            if (isOpen && !e.nativeEvent.isComposing) {
              const step = {ArrowDown: 1, ArrowUp: -1}[e.key]
              const isPlain = !e.shiftKey && !e.ctrlKey && !e.metaKey
              if (step) {
                e.preventDefault()
                setChosen((chosen + step + offered.length) % offered.length)
                return
              }
              if ((e.key === 'Enter' || e.key === 'Tab') && isPlain) {
                e.preventDefault()
                write(offered[chosen])
                return
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                setClosedAt(mention.from)
                return
              }
            }
            onKeyDown?.(e)
          }}
          {...props}
        />
        {isOpen && (
          <Stack
            id={listId}
            role="listbox"
            aria-label={t('Names')}
            spacing={0}
            position="absolute"
            left={0}
            {...(above
              ? {bottom: 'calc(100% + 4px)'}
              : {top: 'calc(100% + 4px)'})}
            zIndex="popover"
            w="full"
            maxW="320px"
            p={1}
            bg="surface"
            borderWidth={1}
            borderColor="gray.100"
            rounded="lg"
            boxShadow="lg"
            // The box keeps the focus.
            onMouseDown={(e) => e.preventDefault()}
          >
            {offered.map((one, index) => (
              <HStack
                key={one.address}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === chosen}
                spacing={2.5}
                px={2}
                py={1.5}
                rounded="md"
                cursor="pointer"
                bg={index === chosen ? 'blue.012' : undefined}
                onMouseMove={() => setChosen(index)}
                onClick={() => write(one)}
              >
                <PersonAvatar address={one.address} boxSize={7} rounded="md" />
                <Text
                  flex={1}
                  minW={0}
                  fontWeight={600}
                  color={STRONG}
                  noOfLines={1}
                >
                  {one.name}
                </Text>
                <IdentityLabel address={one.address} fontSize="sm" />
              </HStack>
            ))}
          </Stack>
        )}
      </Box>
    )
  }
)
