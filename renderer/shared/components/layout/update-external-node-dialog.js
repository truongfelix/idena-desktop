/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {Text, Link} from '@chakra-ui/react'
import NextLink from 'next/link'
import {
  useAutoUpdateState,
  useAutoUpdateDispatch,
} from '../../providers/update-context'
import {PrimaryButton} from '../button'
import {Dialog, DialogBody, DialogFooter, DialogHeader} from '../components'

export function UpdateExternalNodeDialog() {
  const {showExternalUpdateModal} = useAutoUpdateState()
  const {hideExternalNodeUpdateModal} = useAutoUpdateDispatch()

  const {t} = useTranslation()

  return (
    <Dialog
      isOpen={showExternalUpdateModal}
      onClose={hideExternalNodeUpdateModal}
    >
      <DialogHeader>{t('Cannot update remote node')}</DialogHeader>
      <DialogBody>
        <Text>
          <NextLink href="/settings/node" passHref>
            <Link onClick={hideExternalNodeUpdateModal}>
              {t('Use built-in node to have automatic updates')}
            </Link>
          </NextLink>
        </Text>
        <Text>{t('Otherwise, please update your remote node manually.')}</Text>
      </DialogBody>
      <DialogFooter>
        <PrimaryButton onClick={hideExternalNodeUpdateModal}>
          {t('Okay, got it')}
        </PrimaryButton>
      </DialogFooter>
    </Dialog>
  )
}
