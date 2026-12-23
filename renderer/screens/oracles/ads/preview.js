/* eslint-disable react/prop-types */
import {
  Flex,
  HStack,
  Box,
  Modal,
  ModalContent,
  ModalCloseButton,
  ModalOverlay,
  Portal,
} from '@chakra-ui/react'
import {AdBannerContent, AdBannerAuthor} from './banner'
import {AdPromotion} from './drawer'

export function AdPreview({ad, ...props}) {
  return (
    <Modal isCentered {...props}>
      <ModalOverlay />
      <ModalContent w="sm" mb={0} mt="14">
        <Portal>
          <Box
            bg="surface"
            fontSize="md"
            p="2"
            pr="4"
            position="fixed"
            top={0}
            left={0}
            right={0}
            zIndex="modal"
          >
            <Flex justifyContent="space-between">
              <AdBannerContent ad={ad} />
              <HStack spacing="10" align="center">
                <AdBannerAuthor ad={ad} />
                <ModalCloseButton position="initial" />
              </HStack>
            </Flex>
          </Box>
        </Portal>
        <AdPromotion {...ad} />
      </ModalContent>
    </Modal>
  )
}
