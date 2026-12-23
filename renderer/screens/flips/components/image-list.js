/* eslint-disable react/prop-types */
import {Image, Box, Flex, Stack, useTheme, AspectRatio} from '@chakra-ui/react'
import {Draggable} from '@hello-pangea/dnd'
import {LockedImageIcon, PicIcon} from '../../../shared/components/icons'

export function FlipImageList(props) {
  return <Stack spacing={0} {...props} />
}

export function SelectableItem({isActive, isFirst, isLast, ...props}) {
  const {colors} = useTheme()
  return (
    <Box
      position="relative"
      _before={{
        content: `""`,
        roundedTop: isFirst ? 'md' : 0,
        roundedBottom: isLast ? 'md' : 0,
        boxShadow: isActive
          ? `0 0 0 4px ${colors.brandBlue['025']}, inset 0 0 0 2px ${colors.brandBlue['500']}`
          : 'none',
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        right: 0,
        zIndex: isActive ? 'docked' : 'base',
      }}
      {...props}
    />
  )
}

export function DraggableItem({draggableId, index, ...props}) {
  return (
    <Draggable draggableId={draggableId} index={index}>
      {(provided) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          {...props}
        />
      )}
    </Draggable>
  )
}

export function FlipImageListItem({isFirst, isLast, isLocked, ...props}) {
  return (
    <FlipImage
      isLocked={isLocked}
      roundedTop={isFirst ? 'md' : 0}
      roundedBottom={isLast ? 'md' : 0}
      borderBottomWidth={isLast ? '1px' : 0}
      width={120}
      {...props}
    />
  )
}

export function FlipImage({
  src,
  objectFit = 'scale-down',
  roundedTop,
  roundedBottom,
  isLocked,
  ...props
}) {
  return (
    <AspectRatio
      ratio={4 / 3}
      bg="gray.50"
      border="1px"
      borderColor="brandGray.016"
      roundedTop={roundedTop}
      roundedBottom={roundedBottom}
      {...props}
    >
      {/* eslint-disable-next-line no-nested-ternary */}
      {src ? (
        <Image
          alt=""
          src={src}
          objectFit={objectFit}
          fallbackSrc="/static/flips-cant-icn.svg"
          roundedTop={roundedTop}
          roundedBottom={roundedBottom}
        />
      ) : isLocked ? (
        <LockedFlipImage />
      ) : (
        <EmptyFlipImage />
      )}
    </AspectRatio>
  )
}

export function EmptyFlipImage(props) {
  return (
    <Flex align="center" justify="center" px={10} py={6} {...props}>
      <PicIcon boxSize="10" color="gray.100" />
    </Flex>
  )
}

export function LockedFlipImage(props) {
  return (
    <Flex align="center" justify="center" px={10} py={6} {...props}>
      <LockedImageIcon boxSize={8} color="gray.200" />
    </Flex>
  )
}
