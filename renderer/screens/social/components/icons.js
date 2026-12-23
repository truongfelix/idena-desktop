import {Icon} from '@chakra-ui/react'

// Social's icons, one set of lines of the same weight in the text's color (emoji draw differently on each system,
// and keep their own colors on the dark theme).

const lineIcon = (displayName, paths, {filled = false} = {}) => {
  const LineIcon = (props) => (
    <Icon
      viewBox="0 0 24 24"
      boxSize={5}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable={false}
      {...props}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </Icon>
  )
  LineIcon.displayName = displayName
  return LineIcon
}

/** A circle as a path. */
const circle = (x, y, r) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

const HEART =
  'M12 20.2C7.2 16.6 3.5 13.3 3.5 9.2A4.7 4.7 0 0 1 8.2 4.5c1.5 0 2.9.7 3.8 2 .9-1.3 2.3-2 3.8-2a4.7 4.7 0 0 1 4.7 4.7c0 4.1-3.7 7.4-8.5 11z'

export const HeartIcon = lineIcon('HeartIcon', [HEART])
export const HeartFilledIcon = lineIcon('HeartFilledIcon', [HEART], {
  filled: true,
})
const BOOKMARK = 'M6.5 4.5h11V20L12 15.8 6.5 20z'
export const BookmarkIcon = lineIcon('BookmarkIcon', [BOOKMARK])
export const BookmarkFilledIcon = lineIcon('BookmarkFilledIcon', [BOOKMARK], {
  filled: true,
})
export const LinkIcon = lineIcon('LinkIcon', [
  'M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L12 6.3',
  'M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.1-1.1',
])
export const CommentIcon = lineIcon('CommentIcon', [
  'M4 12a8 7.5 0 1 1 4.2 6.6L4 20l1.3-3.8A7 7 0 0 1 4 12z',
])
export const ReplyIcon = lineIcon('ReplyIcon', [
  'M9.5 5.5 4 11l5.5 5.5',
  'M4.5 11H14a6 6 0 0 1 6 6v1.5',
])
export const CoinIcon = lineIcon('CoinIcon', [
  circle(12, 12, 8.5),
  'M12 7.5 15.5 12 12 16.5 8.5 12z',
])
export const MoreIcon = lineIcon(
  'MoreIcon',
  [circle(5.5, 12, 1), circle(12, 12, 1), circle(18.5, 12, 1)],
  {filled: true}
)
export const SearchIcon = lineIcon('SearchIcon', [
  circle(11, 11, 6.5),
  'm16 16 4.5 4.5',
])
export const CloseIcon = lineIcon('CloseIcon', ['M6 6l12 12', 'M18 6 6 18'])
export const CheckIcon = lineIcon('CheckIcon', ['m5 12.5 4.5 4.5L19 7.5'])
export const BackIcon = lineIcon('BackIcon', ['M19 12H5', 'm11 6-6 6 6 6'])
export const UpIcon = lineIcon('UpIcon', ['M12 19V5', 'm6 11 6-6 6 6'])
export const DownIcon = lineIcon('DownIcon', ['M12 5v14', 'm6 13 6 6 6-6'])
export const BellIcon = lineIcon('BellIcon', [
  'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z',
  'M10 20.5h4',
])
export const InfoIcon = lineIcon('InfoIcon', [
  circle(12, 12, 8.5),
  'M12 11.5v4.5',
  'M12 8v.01',
])
export const MailIcon = lineIcon('MailIcon', [
  'M4.5 5.5h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z',
  'm4 7 8 6 8-6',
])
export const PencilIcon = lineIcon('PencilIcon', [
  'M4.5 19.5 5.5 15 16 4.5l3.5 3.5L9 18.5z',
  'm13.5 7 3.5 3.5',
])
export const CopyIcon = lineIcon('CopyIcon', [
  'M9.5 9.5h10v10h-10z',
  'M14.5 6.5v-2h-10v10h2',
])
export const GearIcon = lineIcon('GearIcon', [
  circle(12, 12, 3),
  'M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18',
])
export const PeopleIcon = lineIcon('PeopleIcon', [
  circle(9, 8.5, 3.5),
  'M2.5 19.5c.4-3.6 3-5.5 6.5-5.5s6.1 1.9 6.5 5.5',
  'M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.6c2 .8 3.2 2.5 3.5 4.9',
])
export const ShieldIcon = lineIcon('ShieldIcon', [
  'M12 3.5 19 6v5.5c0 4.3-2.8 7.4-7 9-4.2-1.6-7-4.7-7-9V6z',
  'm9 12 2.2 2.2L15.2 10',
])
export const StarIcon = lineIcon('StarIcon', [
  'm12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.7-5 2.7 1.1-5.5L4 9.7l5.6-.7z',
])
export const LockIcon = lineIcon('LockIcon', [
  'M6.5 11h11v8.5h-11z',
  'M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
])
export const GlobeIcon = lineIcon('GlobeIcon', [
  circle(12, 12, 8.5),
  'M3.5 12h17',
  'M12 3.5c5 5 5 12 0 17c-5-5-5-12 0-17',
])
export const PictureIcon = lineIcon('PictureIcon', [
  'M4.5 5h15a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  circle(8.5, 9.5, 1.5),
  'm4 17.5 5-4.5 3.5 3 3.5-4 4.5 4.5',
])
export const SoundIcon = lineIcon('SoundIcon', [
  circle(7, 17.5, 2.5),
  circle(17, 15.5, 2.5),
  'M9.5 17.5V6.5l10-2v11',
])
export const MicIcon = lineIcon('MicIcon', [
  'M9 6.5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z',
  'M5.5 11.5a6.5 6.5 0 0 0 13 0',
  'M12 18v3',
])
export const StopIcon = lineIcon('StopIcon', ['M7 7h10v10H7z'], {filled: true})
export const PlayIcon = lineIcon('PlayIcon', ['M8 5.5v13l10.5-6.5z'], {
  filled: true,
})
export const PauseIcon = lineIcon(
  'PauseIcon',
  ['M8 6h2v12H8z', 'M14 6h2v12h-2z'],
  {
    filled: true,
  }
)
export const ForwardIcon = lineIcon('ForwardIcon', [
  'M5 12h14',
  'm13 6 6 6-6 6',
])
export const SaveIcon = lineIcon('SaveIcon', [
  'M12 4v11',
  'm7 10.5 5 5 5-5',
  'M5 19.5h14',
])
export const VideoIcon = lineIcon('VideoIcon', [
  'M4 6.5h11a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z',
  'm16 10.5 5-3v9l-5-3',
])
export const MentionIcon = lineIcon('MentionIcon', [
  'M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z',
  'M15.8 8.2V13a2.6 2.6 0 0 0 5.2 0v-1a9 9 0 1 0-3.6 7.2',
])
export const NextIcon = lineIcon('NextIcon', ['m9.5 6 6 6-6 6'])
export const TopicIcon = lineIcon('TopicIcon', [
  'M9.5 4.5 7.5 19.5',
  'M16.5 4.5l-2 15',
  'M5 9.5h14.5',
  'M4.5 14.5H19',
])
export const MutedIcon = lineIcon('MutedIcon', [
  'M4 9.5h3.5L12 5.5v13l-4.5-4H4z',
  'm15.5 9.5 5 5',
  'm20.5 9.5-5 5',
])
export const BlockedIcon = lineIcon('BlockedIcon', [
  circle(12, 12, 8.5),
  'm6 6 12 12',
])
export const WordsIcon = lineIcon('WordsIcon', [
  'M4.5 7h15',
  'M4.5 12h5',
  'M13.5 12h6',
  'M4.5 17h10',
])
export const HiddenIcon = lineIcon('HiddenIcon', [
  'M3.5 12c2-3.8 5-5.7 8.5-5.7s6.5 1.9 8.5 5.7c-2 3.8-5 5.7-8.5 5.7S5.5 15.8 3.5 12z',
  'M4.5 19.5l15-15',
])
