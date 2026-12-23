/* eslint-disable react/prop-types */
import {Stack} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {rem} from '../../../shared/theme'
import {FlipImageList, FlipImageListItem} from './image-list'
import {
  FlipStep,
  FlipStepHeader,
  FlipStepTitle,
  FlipStepSubtitle,
  FlipStepBody,
} from './master'
import {
  FlipKeywordTranslationSwitch,
  FlipKeywordPanel,
  FlipKeyword,
  FlipKeywordName,
} from './keywords'

export function FlipSubmitStep({
  keywords,
  showTranslation,
  locale,
  onSwitchLocale,
  originalOrder,
  order,
  images,
}) {
  const {t} = useTranslation()
  return (
    <FlipStep alignSelf="stretch">
      <FlipStepHeader>
        <FlipStepTitle>{t('Submit flip')}</FlipStepTitle>
        <FlipStepSubtitle>
          {t(
            'Make sure it is not possible to read the shuffled images as a meaningful story'
          )}
        </FlipStepSubtitle>
      </FlipStepHeader>
      <FlipStepBody minH="180px">
        <Stack isInline spacing={10}>
          <FlipKeywordPanel w={rem(320)}>
            {keywords.words.length ? (
              <FlipKeywordTranslationSwitch
                keywords={keywords}
                showTranslation={showTranslation}
                locale={locale}
                onSwitchLocale={onSwitchLocale}
                isInline={false}
              />
            ) : (
              <FlipKeyword>
                <FlipKeywordName>{t('Missing keywords')}</FlipKeywordName>
              </FlipKeyword>
            )}
          </FlipKeywordPanel>
          <Stack isInline spacing={10} justify="center">
            <FlipImageList>
              {originalOrder.map((num, idx) => (
                <FlipImageListItem
                  key={num}
                  src={images[num]}
                  isFirst={idx === 0}
                  isLast={idx === images.length - 1}
                />
              ))}
            </FlipImageList>
            <FlipImageList>
              {order.map((num, idx) => (
                <FlipImageListItem
                  key={num}
                  src={images[num]}
                  isFirst={idx === 0}
                  isLast={idx === images.length - 1}
                />
              ))}
            </FlipImageList>
          </Stack>
        </Stack>
      </FlipStepBody>
    </FlipStep>
  )
}
