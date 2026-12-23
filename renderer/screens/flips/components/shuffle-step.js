/* eslint-disable react/prop-types */
import {Box, Flex, Stack, Icon} from '@chakra-ui/react'
import {DragDropContext, Droppable} from '@hello-pangea/dnd'
import {useTranslation} from 'react-i18next'
import {IconButton2} from '../../../shared/components/button'
import {reorder} from '../../../shared/utils/arr'
import {CycleIcon, MoveIcon, UndoIcon} from '../../../shared/components/icons'
import {FlipImageList, DraggableItem, FlipImageListItem} from './image-list'
import {
  FlipStep,
  FlipStepHeader,
  FlipStepTitle,
  FlipStepSubtitle,
} from './master'

export function FlipEditorIcon(props) {
  return (
    <Box as={Icon} boxSize={5} _hover={{color: 'brandBlue.500'}} {...props} />
  )
}

export function FlipShuffleStep({
  images,
  originalOrder,
  order,
  onShuffle,
  onManualShuffle,
  onReset,
}) {
  const {t} = useTranslation()

  return (
    <FlipStep alignSelf="stretch">
      <FlipStepHeader>
        <FlipStepTitle>{t('Shuffle images')}</FlipStepTitle>
        <FlipStepSubtitle>
          {t(
            'To prevent bots from solving the flip, make the shuffled story meaningless to humans only'
          )}
        </FlipStepSubtitle>
      </FlipStepHeader>
      <Stack isInline spacing={10} align="center" mx="auto">
        <Stack isInline spacing={10} justify="center">
          <FlipImageList>
            {originalOrder.map((num, idx) => (
              <FlipImageListItem
                key={num}
                src={images[num]}
                isFirst={idx === 0}
                isLast={idx === images.length - 1}
                opacity={0.3}
              />
            ))}
          </FlipImageList>
          <FlipImageList>
            <DragDropContext
              onDragEnd={(result) => {
                if (
                  result.destination &&
                  result.destination.index !== result.source.index
                ) {
                  onManualShuffle(
                    reorder(
                      order,
                      result.source.index,
                      result.destination.index
                    )
                  )
                }
              }}
            >
              <Droppable droppableId="flip-shuffle">
                {(provided) => (
                  <div ref={provided.innerRef} {...provided.droppableProps}>
                    {order.map((num, idx) => (
                      <DraggableItem
                        key={num}
                        draggableId={`pic-${num}`}
                        index={idx}
                      >
                        <Box position="relative">
                          <Flex
                            align="center"
                            justify="center"
                            bg="brandGray.080"
                            size={8}
                            rounded="md"
                            position="absolute"
                            top={1}
                            right={1}
                            zIndex={1}
                          >
                            <MoveIcon boxSize="5" color="white" />
                          </Flex>
                          <FlipImageListItem
                            isFirst={idx === 0}
                            isLast={idx === images.length - 1}
                            src={images[num]}
                          />
                        </Box>
                      </DraggableItem>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          </FlipImageList>
        </Stack>
        <Stack spacing={1}>
          <IconButton2 icon={<CycleIcon />} onClick={onShuffle}>
            {t('Shuffle images')}
          </IconButton2>
          <IconButton2 icon={<UndoIcon />} onClick={onReset}>
            {t('Reset to default')}
          </IconButton2>
        </Stack>
      </Stack>
    </FlipStep>
  )
}
