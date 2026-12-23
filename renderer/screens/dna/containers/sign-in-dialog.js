/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Image, Stack, Text} from '@chakra-ui/react'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {
  findSite,
  loadConnectedSites,
  recordSignIn,
  saveConnectedSites,
  signInSite,
} from '../connected-sites'
import {SecondaryButton, PrimaryButton} from '../../../shared/components/button'
import {
  DnaDialog,
  DnaDialogAvatar,
  MediaDnaDialogStat,
  SimpleDnaDialogStat,
} from '../components'
import {signIn, isValidUrl, dnaCallbackSite} from '../utils'
import {DialogBody, DialogFooter} from '../../../shared/components/components'
import {GlobeIcon} from '../../../shared/components/icons'

export function DnaSignInDialog({
  token,
  authenticationEndpoint,
  nonceEndpoint,
  disconnectEndpoint,
  callbackUrl,
  faviconUrl,
  onSignInError,
  onClose,
  ...props
}) {
  const {t, i18n} = useTranslation()

  const initialRef = React.useRef()

  const {address} = useIdentityState()

  // Idena Connect (B-318): whether this account signed in to the site before, read each time the dialog opens (it
  // stays mounted between links) once the address is known, and kept while it closes; undefined: not read yet.
  const site = signInSite({
    authenticationEndpoint,
    nonceEndpoint,
    callbackUrl,
    disconnectEndpoint,
    faviconUrl,
  })
  const {host: callbackHost} = dnaCallbackSite(callbackUrl, faviconUrl)
  // The icon of the site that receives the signature (none: the globe).
  const siteFavicon = site.favicon
  const {isOpen} = props
  const [known, setKnown] = React.useState()
  React.useEffect(() => {
    if (isOpen && site.site && address)
      setKnown(findSite(loadConnectedSites(), site.site, address))
    else if (isOpen) setKnown(undefined)
  }, [address, isOpen, site.site])

  // One sign-in per click: the button waits for the site's answer.
  const [isSigningIn, setIsSigningIn] = React.useState(false)

  return (
    <DnaDialog
      initialFocusRef={initialRef}
      title={t('Login confirmation')}
      onClose={onClose}
      {...props}
    >
      <DialogBody>
        <Stack spacing={5}>
          <Text>
            {t(
              'Please confirm that you want to use your public address for the website login'
            )}
          </Text>
          <Stack spacing="px" borderRadius="lg" overflow="hidden">
            {/* The site that receives the signature: the one the person signs in to. */}
            <MediaDnaDialogStat
              label={t('Website')}
              value={site.host || callbackHost}
            >
              {siteFavicon ? (
                <Image
                  alt=""
                  src={siteFavicon}
                  ignoreFallback
                  borderRadius="md"
                  h={10}
                  w={10}
                />
              ) : (
                <GlobeIcon color="blue.500" boxSize="10" />
              )}
            </MediaDnaDialogStat>
            <MediaDnaDialogStat label={t('My address')} value={address}>
              <DnaDialogAvatar address={address} />
            </MediaDnaDialogStat>
            <SimpleDnaDialogStat label={t('Token')} value={token} />
          </Stack>
          {known !== undefined && (
            <Text color="muted" fontSize="sm">
              {known
                ? t(
                    'You signed in to {{host}} with this account before, last on {{date}}.',
                    {
                      host: site.host,
                      date: new Date(known.lastAt).toLocaleString(
                        i18n.language
                      ),
                    }
                  )
                : t('First sign-in to {{host}} with this account.', {
                    host: site.host,
                  })}
            </Text>
          )}
          {site.returnHost && (
            <Text color="red.text" fontSize="sm">
              {t(
                'After the sign-in you go to {{other}}, not {{host}}. Confirm only if you came here from {{host}}.',
                {host: site.host, other: site.returnHost}
              )}
            </Text>
          )}
          {site.nonceHost && (
            <Text color="red.text" fontSize="sm">
              {t(
                'The signature is sent to {{host}}, for a code asked of {{other}}. Confirm only if you trust {{host}}.',
                {host: site.host, other: site.nonceHost}
              )}
            </Text>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
        <PrimaryButton
          maxH={8}
          maxW={48}
          overflow="hidden"
          wordBreak="break-all"
          ref={initialRef}
          // No sign-in before the account is read: the site would get no address.
          isDisabled={!address}
          isLoading={isSigningIn}
          onClick={async () => {
            if (isSigningIn) return
            setIsSigningIn(true)
            signIn(
              {token, address, nonceEndpoint, authenticationEndpoint},
              {
                siteError: ({named, site: other}) =>
                  t('This sign-in was made for {{named}}, not {{site}}', {
                    named,
                    site: other,
                  }),
              }
            )
              .then(() => {
                // The list of Idena Connect: the sign-in the site accepted.
                if (site.site)
                  saveConnectedSites(
                    recordSignIn(
                      loadConnectedSites(),
                      {
                        site: site.site,
                        address,
                        website: site.website,
                        disconnectEndpoint: site.disconnectEndpoint,
                      },
                      Date.now()
                    )
                  )
                if (isValidUrl(callbackUrl)) global.openExternal(callbackUrl)
                else onSignInError('Invalid callback URL')
              })
              .catch(({message}) => {
                global.logger.error(message)
                if (onSignInError) onSignInError(message)
              })
              .finally(() => {
                setIsSigningIn(false)
                onClose()
              })
          }}
        >
          {t('Confirm')}
        </PrimaryButton>
      </DialogFooter>
    </DnaDialog>
  )
}
