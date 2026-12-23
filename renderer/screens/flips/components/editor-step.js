/* eslint-disable react/prop-types */
import React from 'react'
import {Text, Box, Stack} from '@chakra-ui/react'
import {DragDropContext, Droppable} from '@hello-pangea/dnd'
import {useTranslation} from 'react-i18next'
import FlipEditor from './flip-editor'
import {reorder} from '../../../shared/utils/arr'
import {formatKeywords} from '../keywords'
import {
  FlipImageList,
  SelectableItem,
  DraggableItem,
  FlipImageListItem,
} from './image-list'
import {
  FlipStep,
  FlipStepHeader,
  FlipStepTitle,
  FlipStepSubtitle,
} from './master'

export function FlipEditorStep({
  keywords,
  showTranslation,
  originalOrder,
  images,
  adversarialImageId,
  scenes,
  onChangeImage,
  onChangeOriginalOrder,
  onPainting,
  onChangeAdversarialId,
}) {
  const {t} = useTranslation()

  const [currentIndex, setCurrentIdx] = React.useState(0)

  const {words, translations} = keywords

  const hasBothTranslations = translations.reduce(
    (acc, {length}) => !!length && acc,
    true
  )

  return (
    <FlipStep>
      <FlipStepHeader>
        <FlipStepTitle>{t('Select images to tell your story')}</FlipStepTitle>
        <FlipStepSubtitle>
          {t(
            `To confuse bots, make up a story that only a human can interpret. Both`
          )}{' '}
          <Text as="mark">
            {formatKeywords(
              hasBothTranslations && showTranslation
                ? translations.map(([{name, desc}]) => ({
                    name,
                    desc,
                  }))
                : words
            )}
          </Text>{' '}
          {t(`should be clearly visible.`)}
        </FlipStepSubtitle>
      </FlipStepHeader>
      <Stack isInline spacing={10}>
        <FlipImageList>
          <DragDropContext
            onDragEnd={(result) => {
              if (
                result.destination &&
                result.destination.index !== result.source.index
              ) {
                setCurrentIdx(result.destination.index)

                onChangeOriginalOrder(
                  reorder(
                    originalOrder,
                    result.source.index,
                    result.destination.index
                  )
                )
              }
            }}
          >
            <Droppable droppableId="flip-editor">
              {(provided) => (
                <div ref={provided.innerRef} {...provided.droppableProps}>
                  {originalOrder.map((num, idx) => (
                    <DraggableItem
                      key={num}
                      draggableId={`image-${num}`}
                      index={idx}
                    >
                      <SelectableItem
                        isActive={idx === currentIndex}
                        isFirst={idx === 0}
                        isLast={idx === images.length - 1}
                        onClick={() => setCurrentIdx(idx)}
                      >
                        <FlipImageListItem
                          isFirst={idx === 0}
                          isLast={idx === images.length - 1}
                          isLocked={num === adversarialImageId}
                          src={images[num]}
                        />
                      </SelectableItem>
                    </DraggableItem>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        </FlipImageList>
        <Box>
          {originalOrder.map((num, idx) => (
            <FlipEditor
              key={num}
              idx={num}
              visible={currentIndex === idx}
              src={images[num]}
              scene={scenes?.[num]}
              keywords={words}
              adversarialId={adversarialImageId}
              onChange={(url, scene) => {
                onChangeImage(url, num, scene)
              }}
              onChanging={onPainting}
              onChangeAdversarial={onChangeAdversarialId}
            />
          ))}
        </Box>
      </Stack>
    </FlipStep>
  )
}
