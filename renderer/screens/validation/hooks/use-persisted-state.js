import {useQuery} from 'react-query'
import {State} from 'xstate'
import {loadValidationState} from '../utils'
import {useCoinbase} from '../../../shared/hooks/use-node-query'

export function usePersistedValidationState(options) {
  const coinbase = useCoinbase()

  return useQuery({
    queryKey: ['validationState', coinbase],
    queryFn: () => {
      const validationStateDefinition = loadValidationState()

      if (validationStateDefinition) {
        return State.create(validationStateDefinition)
      }
    },
    ...options,
  })
}
