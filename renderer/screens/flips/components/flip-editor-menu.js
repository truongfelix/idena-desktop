/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Stack, Menu, MenuList, MenuItem, Icon} from '@chakra-ui/react'
import {
  ClipboardIcon,
  CopyIcon,
  DeleteIcon,
} from '../../../shared/components/icons'

export function EditorContextMenu({
  x,
  y,
  isDeletable,
  onCopy,
  onPaste,
  onDelete,
  ...props
}) {
  const {t} = useTranslation()

  return (
    <Menu {...props}>
      <FlipEditorMenuList position="absolute" top={y} left={x} zIndex="popover">
        <FlipEditorMenuItem onClick={onCopy}>
          <FlipEditorMenuItemIcon as={CopyIcon} />
          {`${t('Copy')} (${global.isMac ? 'Cmd+C' : 'Ctrl+C'})`}
        </FlipEditorMenuItem>

        <FlipEditorMenuItem onClick={onPaste}>
          <FlipEditorMenuItemIcon as={ClipboardIcon} />
          {`${t('Paste image')} (${global.isMac ? 'Cmd+V' : 'Ctrl+V'})`}
        </FlipEditorMenuItem>

        <FlipEditorMenuItem
          isDisabled={!isDeletable}
          onClick={onDelete}
          color="red.text"
        >
          <FlipEditorMenuItemIcon as={DeleteIcon} color="red.500" />
          {t('Delete')}
        </FlipEditorMenuItem>
      </FlipEditorMenuList>
    </Menu>
  )
}

export function FlipEditorMenuList(props) {
  return (
    <MenuList
      border="none"
      shadow="0 4px 6px 0 rgba(83, 86, 92, 0.24), 0 0 2px 0 rgba(83, 86, 92, 0.2)"
      rounded="lg"
      py="2"
      minW={145}
      {...props}
    />
  )
}

export function FlipEditorMenuItem({children, ...props}) {
  return (
    <MenuItem
      color="gray.500"
      fontWeight={500}
      px="3"
      py="1.5"
      _hover={{bg: 'gray.50'}}
      _focus={{bg: 'gray.50'}}
      _selected={{bg: 'gray.50'}}
      _active={{bg: 'gray.50'}}
      {...props}
    >
      <Stack isInline spacing={2} align="center">
        {React.Children.map(children, (child) => (
          <Box>{child}</Box>
        ))}
      </Stack>
    </MenuItem>
  )
}

export function FlipEditorMenuItemIcon(props) {
  return <Icon boxSize="5" color="blue.500" {...props} />
}
