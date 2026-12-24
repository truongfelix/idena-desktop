import {Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import Layout from '../../shared/components/layout'
import {ErrorAlert, Page} from '../../shared/components/components'
import {SecondaryButton} from '../../shared/components/button'
import {setAgentsPaused} from '../../screens/settings/agent/api'
import {AgentsHeader} from '../../screens/agents/agents-header'
import {usePendingActions} from '../../screens/agents/pending-api'
import {ToApprove} from '../../screens/agents/to-approve'
import {useAgents} from '../../screens/agents/use-agents'

/** Agents, To approve: what the agents prepared and wait for the person's click to do. */
export default function ToApprovePage() {
  const {t} = useTranslation()
  const pending = usePendingActions()
  const {list, error, run} = useAgents()
  return (
    <Layout>
      <Page>
        <Stack spacing={6} w="full" maxW="5xl">
          <AgentsHeader toApprove={(pending || []).length} />
          {error && <ErrorAlert>{error}</ErrorAlert>}
          {list && list.paused && (
            // Nothing can be approved during the pause (main/agent/pending.js).
            <Stack align="flex-start" spacing={3}>
              <Text>
                {t('Every agent is paused: none acts until you resume them.', {
                  nsSeparator: '!!',
                })}
              </Text>
              <SecondaryButton
                onClick={() => run(() => setAgentsPaused(false))}
              >
                {t('Resume all agents')}
              </SecondaryButton>
            </Stack>
          )}
          <ToApprove items={pending} />
        </Stack>
      </Page>
    </Layout>
  )
}
