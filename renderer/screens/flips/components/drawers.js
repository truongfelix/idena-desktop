/* eslint-disable react/prop-types */
import {
  Text,
  Flex,
  Stack,
  Heading,
  FormControl,
  Input,
  HStack,
  Center,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {PrimaryButton, SecondaryButton} from '../../../shared/components/button'
import {rem} from '../../../shared/theme'
import {
  Drawer,
  DrawerHeader,
  DrawerBody,
  FormLabel,
  DrawerFooter,
} from '../../../shared/components/components'
import {DeleteIcon, PublishFlipIcon} from '../../../shared/components/icons'
import {AdDrawer} from '../../oracles/ads/containers'
import {FlipImageList, FlipImageListItem, FlipImage} from './image-list'
import {
  FlipKeywordPanel,
  FlipKeyword,
  FlipKeywordName,
  FlipKeywordDescription,
} from './keywords'

export function DeleteFlipDrawer({hash, cover, isMissing, onDelete, ...props}) {
  const {t} = useTranslation()
  return (
    <Drawer {...props}>
      <DrawerHeader>
        <Flex
          align="center"
          justify="center"
          bg="red.012"
          h={12}
          w={12}
          rounded="xl"
        >
          <DeleteIcon boxSize="6" color="red.500" />
        </Flex>
        <Heading fontSize="lg" fontWeight={500} color="gray.500" mt="4">
          {t('Delete flip')}
        </Heading>
      </DrawerHeader>
      <DrawerBody>
        {!isMissing && (
          <Text color="gray.500" fontSize="md">
            {t('Deleted flip will be moved to the drafts.')}
          </Text>
        )}
        <FlipImage
          src={cover}
          boxSize={160}
          objectFit="cover"
          mx="auto"
          mt={8}
          mb={38}
          rounded="lg"
        />
        <FormControl mb={6}>
          <FormLabel htmlFor="hashInput" mb={2}>
            {t('Flip hash')}
          </FormLabel>
          <Input
            id="hashInput"
            h={8}
            borderColor="gray.300"
            lineHeight={rem(18)}
            px={3}
            pt="3/2"
            pb={2}
            mb={2}
            value={hash}
            isReadOnly
            _readOnly={{
              bg: 'gray.50',
              borderColor: 'gray.300',
              color: 'muted',
            }}
          />
        </FormControl>
        <PrimaryButton
          colorScheme="red"
          display="flex"
          ml="auto"
          _hover={{
            bg: 'rgb(227 60 60)',
          }}
          onClick={onDelete}
        >
          {t('Delete')}
        </PrimaryButton>
      </DrawerBody>
    </Drawer>
  )
}

export function PublishFlipDrawer({isPending, flip, onSubmit, ...props}) {
  const {t} = useTranslation()

  return (
    <AdDrawer isMining={isPending} {...props}>
      <DrawerHeader>
        <Stack spacing={4}>
          <Center
            alignSelf="flex-start"
            bg="blue.012"
            w={12}
            minH={12}
            rounded="xl"
          >
            <PublishFlipIcon boxSize={6} color="blue.500" />
          </Center>
          <Heading color="gray.500" fontSize="lg" fontWeight={500}>
            {t('Submit flip')}
          </Heading>
        </Stack>
      </DrawerHeader>
      <DrawerBody overflowY="auto" mx={-6} mt="3">
        <Stack spacing={6} fontSize="md" px={6} align="center">
          <HStack spacing="3">
            <FlipImageList>
              {flip.originalOrder.map((num, idx) => (
                <FlipImageListItem
                  key={num}
                  src={flip?.images[num]}
                  isFirst={idx === 0}
                  isLast={idx === (flip ?? []).images.length - 1}
                  w="24"
                />
              ))}
            </FlipImageList>
            <FlipImageList>
              {flip.order.map((num, idx) => (
                <FlipImageListItem
                  key={num}
                  src={flip?.images[num]}
                  isFirst={idx === 0}
                  isLast={idx === (flip ?? []).images.length - 1}
                  w="24"
                />
              ))}
            </FlipImageList>
          </HStack>
          <FlipKeywordPanel w="full">
            <Stack spacing="4">
              {flip.keywords.map((word) => (
                <FlipKeyword key={word.id}>
                  <FlipKeywordName>{word.name}</FlipKeywordName>
                  <FlipKeywordDescription>{word.desc}</FlipKeywordDescription>
                </FlipKeyword>
              ))}
            </Stack>
          </FlipKeywordPanel>
        </Stack>
      </DrawerBody>
      <DrawerFooter>
        <HStack>
          {/* eslint-disable-next-line react/destructuring-assignment */}
          <SecondaryButton onClick={props.onClose}>
            {t('Not now')}
          </SecondaryButton>
          <PrimaryButton
            isLoading={isPending}
            loadingText={t('Mining...')}
            onClick={onSubmit}
          >
            {t('Submit')}
          </PrimaryButton>
        </HStack>
      </DrawerFooter>
    </AdDrawer>
  )
}
