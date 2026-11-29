import './MenuScreen.css'
import { useLevelUp } from '../data/useLevelUp'
import { LevelUpScreen } from './LevelUpScreen'
import { ReviewForecast } from './ReviewForecast'
import { StudyMenu } from './StudyMenu'
import { WaniKaniProgress } from '../status/WaniKaniProgress'

interface Props {
  /** The user's level once the first sync has finished; undefined while it's still running. */
  syncedLevel: number | undefined
  token: string
  onUnauthorized: () => void
  onStartLessons: () => void
  onStartReviews: () => void
}

export function MenuScreen({ syncedLevel, token, onUnauthorized, onStartLessons, onStartReviews }: Props) {
  const { isLevelUp, dismissLevelUp } = useLevelUp(syncedLevel)
  const isSyncing = syncedLevel === undefined

  if (isLevelUp && syncedLevel !== undefined) return <LevelUpScreen level={syncedLevel} onDismiss={dismissLevelUp} />
  return (
    <div className="menu">
      <StudyMenu isLoading={isSyncing} onStartLessons={onStartLessons} onStartReviews={onStartReviews} />
      <ReviewForecast isLoading={isSyncing} />
      <div className="menu-progress">
        <WaniKaniProgress apiKey={token} onInvalidApiKey={onUnauthorized} />
      </div>
    </div>
  )
}
