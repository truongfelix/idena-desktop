/* eslint-disable react/prop-types */
import React, {useRef, useCallback, useState} from 'react'
import {Box} from '@chakra-ui/react'
import {objectFilter} from './image-editor-model'
import {IMAGE_WIDTH, IMAGE_HEIGHT} from './editor-image'

export function ImageEraseEditor({
  url,
  brushWidth,
  imageObjectProps,
  onDone,
  onChanging,
  isDone,
}) {
  const canvasRef = useRef()
  const [isMouseDown, setIsMouseDown] = useState(false)

  React.useEffect(() => {
    if (isDone && onDone) {
      if (canvasRef.current) {
        onDone(canvasRef.current.toDataURL())
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDone])

  const handleMouseMove = useCallback(
    (e) => {
      const ctx = canvasRef.current && canvasRef.current.getContext('2d')

      const x = e.nativeEvent.offsetX
      const y = e.nativeEvent.offsetY
      if (ctx && isMouseDown) {
        onChanging()
        ctx.globalCompositeOperation = 'destination-out'

        ctx.beginPath()
        ctx.arc(x, y, brushWidth / 2, 0, 2 * Math.PI)
        ctx.fill()
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canvasRef, isMouseDown]
  )

  const handleMouseDown = () => {
    setIsMouseDown(true)

    onChanging()
  }

  const handleMouseUp = () => {
    setIsMouseDown(false)
  }

  React.useEffect(() => {
    let ignore = false

    async function init() {
      if (!ignore && canvasRef.current) {
        let img = new Image()
        img.setAttribute('crossOrigin', 'anonymous')
        img.src = url
        img.onload = function () {
          const width =
            img.width * ((imageObjectProps && imageObjectProps.scaleX) || 1)
          const height =
            img.height * ((imageObjectProps && imageObjectProps.scaleY) || 1)
          canvasRef.current.width = width
          canvasRef.current.height = height

          const ctx = canvasRef.current.getContext('2d')
          ctx.drawImage(img, 0, 0, width, height)

          img = null
        }
      }
    }
    init()
    return () => {
      ignore = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasRef])

  const left =
    // eslint-disable-next-line no-unsafe-optional-chaining
    imageObjectProps?.x -
    // eslint-disable-next-line no-unsafe-optional-chaining
    (imageObjectProps?.width * imageObjectProps?.scaleX) / 2 +
    1

  const top =
    // eslint-disable-next-line no-unsafe-optional-chaining
    imageObjectProps?.y -
    // eslint-disable-next-line no-unsafe-optional-chaining
    (imageObjectProps?.height * imageObjectProps?.scaleY) / 2 +
    1

  const angle = imageObjectProps?.angle ?? 0

  return (
    <Box position="relative">
      <Box
        position="absolute"
        top={0}
        left={0}
        height={IMAGE_HEIGHT - 2}
        width={IMAGE_WIDTH - 2}
        overflow="hidden"
        zIndex={100}
      >
        <Box
          borderRadius="xl"
          w="full"
          h="full"
          cursor="crosshair"
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
        >
          <Box
            ref={canvasRef}
            as="canvas"
            bg="transparent"
            position="absolute"
            left={`${left}px`}
            top={`${top}px`}
            transform={`rotate(${angle}deg)`}
            // Shown as the picture is drawn; the eraser works on its own pixels (B-198).
            style={{
              filter: objectFilter({brightness: imageObjectProps?.brightness}),
            }}
            onMouseMove={(e) => handleMouseMove(e)}
          />
        </Box>
      </Box>
    </Box>
  )
}
