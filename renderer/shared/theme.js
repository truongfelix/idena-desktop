import {keyframes, theme as defaultTheme} from '@chakra-ui/react'

// The colours that change with the theme (B-166): CSS variables, the light value by default and the dark one under
// prefers-color-scheme: dark, which the main process sets from the user's choice (main/theme.js). The neutral
// names below (surface, gray, brandGray, graphite) point at them, so a page written with those names follows the
// theme; colours used on purpose in both themes (blue, red, green, orange, white text on them) stay fixed.
// Each entry: [light, dark], as "r g b" (rgb(var(--…) / alpha) gives its transparent shades).
const THEMED_COLORS = {
  surface: ['255 255 255', '32 33 36'],
  'gray-50': ['245 246 247', '44 46 50'],
  'gray-100': ['210 212 217', '72 75 81'],
  'gray-300': ['232 234 237', '58 61 66'],
  // The secondary text: 4.5 to 1 at least on the surface and on gray-50 (WCAG AA), in both themes.
  muted: ['107 110 116', '165 168 173'],
  // The brand's blue as text, icons and borders: 4.5 to 1 at least, also on its own pale tint.
  blue: ['36 96 216', '97 150 255'],
  // Red, green, orange and purple as text: 4.5 to 1 at least on the surface, on gray-50 and on their own pale tint, in
  // both themes. The bright ones (500) are for icons, borders and fills: too light to read on white.
  'red-text': ['184 34 34', '255 138 138'],
  'green-text': ['10 112 60', '39 217 128'],
  'orange-text': ['158 74 14', '255 163 102'],
  'purple-text': ['143 45 184', '226 150 255'],
  text: ['83 86 92', '225 227 231'],
  strong: ['17 17 17', '240 240 240'],
  graphite: ['69 72 77', '24 25 28'],
  // Dark boxes with white text (the sidebar, the validation's countdown): the text grey in the light theme.
  panel: ['83 86 92', '24 25 28'],
  // The agent's marks in a validation (B-230), and the text on them.
  agent: ['91 63 196', '196 181 253'],
  'agent-on': ['255 255 255', '22 22 29'],
}

// The identity states' colours on the dark theme (screens/social/format.js, themedIdentityColor): the light ones, as
// the phone app's, are too dark to read there.
const DARK_IDENTITY_COLORS = {
  Human: '#E0B040',
  Verified: '#6FB1F5',
  Newbie: '#6CC474',
  Candidate: '#4FC3D0',
  Invite: '#CE93D8',
  Suspended: '#FF9A5C',
  Zombie: '#F08A8A',
  Killed: '#BCA299',
  Vouched: '#F08AB4',
}

const darkIdentityVariables = Object.fromEntries(
  Object.entries(DARK_IDENTITY_COLORS).map(([state, color]) => [
    `--idena-id-${state}`,
    color,
  ])
)

function themedVariables(index) {
  return Object.fromEntries(
    Object.entries(THEMED_COLORS).map(([name, values]) => [
      `--idena-${name}`,
      values[index],
    ])
  )
}

const themed = (name, alpha) =>
  alpha === undefined
    ? `rgb(var(--idena-${name}))`
    : `rgb(var(--idena-${name}) / ${alpha})`

// Chakra's skeleton drops a colour it cannot parse, as every themed one (a CSS variable): its bars were invisible.
const skeletonColor = (colors, name) => {
  const [color, shade] = name.split('.')
  const value = colors[color]
  return (shade ? value?.[shade] : value) ?? name
}

function skeletonStyle({theme: current, startColor, endColor, speed}) {
  const start = skeletonColor(current.colors, startColor ?? 'gray.50')
  const end = skeletonColor(current.colors, endColor ?? 'gray.100')
  const fade = keyframes({
    from: {borderColor: start, background: start},
    to: {borderColor: end, background: end},
  })
  return {
    borderColor: start,
    background: end,
    animation: `${speed}s linear infinite alternate ${fade}`,
  }
}

const breakpoints = {
  sm: '30em',
  md: '40em',
  lg: '52em',
  xl: '64em',
}

export const theme = {
  colors: {
    black: '#16161D',
    blue: {
      '010': 'rgb(87 143 255 / 0.1)',
      '012': 'rgb(87 143 255 / 0.12)',
      '020': 'rgb(87 143 255 / 0.2)',
      '025': 'rgb(87 143 255 / 0.25)',
      '030': 'rgb(87 143 255 / 0.3)',
      '032': 'rgb(87 143 255 / 0.32)',
      '090': 'rgb(87 143 255 / 0.9)',
      200: themed('blue'),
      300: 'rgba(87, 143, 255, .12)',
      500: themed('blue'),
      600: themed('blue'),
      // Under white text or a white icon, in both themes (4.5 to 1 at least), and the same pointed at.
      solid: 'rgb(36 96 216)',
      solidHover: 'rgb(28 79 184)',
      // On a box dark in both themes (panel, graphite).
      onDark: 'rgb(150 187 255)',
    },
    // The window's background (cards, dialogs, menus): white in the light theme.
    surface: themed('surface'),
    // A dark box with white text, in both themes (THEMED_COLORS.panel).
    panel: themed('panel'),
    gray: {
      '016': themed('text', 0.16),
      '030': themed('text', 0.3),
      '064': themed('text', 0.64),
      '080': themed('text', 0.8),
      10: 'rgba(255,255,255,0.1)',
      50: themed('gray-50'),
      100: themed('gray-100'),
      200: themed('gray-100'),
      212: themed('gray-100', 0.12),
      300: themed('gray-300'),
      500: themed('text'),
      600: themed('text'),
      800: themed('text'),
      900: themed('strong'),
      980: themed('strong', 0.8),
    },
    red: {
      '010': 'rgb(255 102 102 /0.10)',
      '012': 'rgb(255 102 102 /0.12)',
      '016': 'rgb(255 102 102 /0.16)',
      '020': 'rgb(255 102 102 /0.20)',
      '025': 'rgb(255 102 102 /0.25)',
      '050': 'rgb(255 102 102 /0.50)',
      '090': 'rgb(255 102 102 /0.90)',
      500: 'rgb(255, 102, 102)',
      // Under white text or a white icon, in both themes (4.5 to 1 at least), and the same pointed at.
      solid: 'rgb(200 44 44)',
      solidHover: 'rgb(170 32 32)',
      text: themed('red-text'),
      // On a box dark in both themes (panel), also on its own pale tint.
      onDark: 'rgb(255 224 224)',
    },
    green: {
      '010': 'rgb(39 217 128 /.1)',
      '020': 'rgb(39 217 128 /.2)',
      '040': 'rgb(39 217 128 /.4)',
      '050': 'rgb(39 217 128 /.5)',
      500: 'rgb(39 217 128)',
      solid: 'rgb(14 122 66)',
      text: themed('green-text'),
      // On a box dark in both themes (panel), also on its own pale tint.
      onDark: 'rgb(204 250 227)',
    },
    orange: {
      '010': 'rgb(255 163 102 /0.1)',
      '020': 'rgb(255 163 102 /0.2)',
      '040': 'rgb(255 163 102 /0.5)',
      '050': 'rgb(255 163 102 /0.5)',
      500: 'rgb(255, 163, 102)',
      solid: 'rgb(174 82 16)',
      text: themed('orange-text'),
      // On a box dark in both themes (panel), also on its own pale tint.
      onDark: 'rgb(255 232 214)',
    },
    purple: {
      '020': 'rgb(218 121 255 /0.2)',
      text: themed('purple-text'),
    },
    warning: {
      '016': 'rgba(255, 163, 102, 0.16)',
      100: 'rgba(255, 163, 102, 0.2)',
      400: 'rgb(255, 163, 102)',
      500: 'rgb(255, 163, 102)',
    },
    success: {
      '016': 'rgba(39, 217, 128, 0.16)',
      100: 'rgba(39, 217, 128, 0.2)',
      400: 'rgb(39, 217, 128)',
    },
    muted: themed('muted'),
    // The secondary text on a box dark in both themes (panel, graphite).
    mutedOnDark: 'rgb(188, 190, 195)',
    brand: {
      gray: themed('text'),
      blue: themed('blue'),
    },
    brandGray: {
      '005': themed('text', 0.05),
      '006': themed('text', 0.06),
      '016': themed('text', 0.16),
      '060': themed('text', 0.6),
      '080': themed('text', 0.8),
      500: themed('text'),
    },
    brandBlue: {
      10: 'rgba(87, 143, 255, 0.12)',
      20: 'rgba(87, 143, 255, 0.24)',
      '025': 'rgba(87, 143, 255, 0.25)',
      50: 'rgba(87, 143, 255, 0.24)',
      100: themed('blue'),
      200: themed('blue'),
      300: themed('blue'),
      400: themed('blue'),
      500: themed('blue'),
      600: themed('blue'),
      700: themed('blue'),
    },
    xblack: {
      '016': 'rgb(0 0 0 /0.16)',
      '080': 'rgb(0 0 0 /0.8)',
    },
    xwhite: {
      '010': 'rgb(255 255 255 /0.10)',
      '016': 'rgb(255 255 255 /0.16)',
      '040': 'rgb(255 255 255 /0.4)',
      '050': 'rgba(255, 255, 255, 0.5)',
      '085': 'rgba(255, 255, 255, 0.85)',
      '090': 'rgba(255, 255, 255, 0.9)',
    },
    graphite: {
      500: themed('graphite'),
    },
  },
  styles: {
    global: {
      ':root': themedVariables(0),
      '@media (prefers-color-scheme: dark)': {
        ':root': {
          ...themedVariables(1),
          ...darkIdentityVariables,
          colorScheme: 'dark',
        },
      },
      body: {
        bg: 'surface',
        color: 'gray.800',
      },
    },
  },
  fonts: {
    body: ['Inter', defaultTheme.fonts.body].join(', '),
    heading: ['Inter', defaultTheme.fonts.heading].join(', '),
  },
  fontSizes: {
    sm: '11px',
    md: '13px',
    mdx: '14px',
    base: '16px',
    lg: '18px',
    xl: '28px',
  },
  breakpoints,
  space: {
    '1/2': '2px',
    '3/2': '6px',
  },
  sizes: {
    sm: rem(360),
    mdx: '400px',
    md: rem(480),
  },
  radii: {
    sm: '0.25rem',
    md: rem(6),
    xl: '0.75rem',
  },
  components: {
    Skeleton: {
      baseStyle: skeletonStyle,
    },
    Popover: {
      baseStyle: {
        content: {
          bg: 'surface',
        },
      },
    },
    Modal: {
      baseStyle: {
        overlay: {
          bg: 'xblack.080',
        },
        dialog: {
          bg: 'surface',
        },
      },
      sizes: {
        mdx: {
          dialog: {
            maxW: '400px',
          },
        },
        440: {
          dialog: {
            maxW: '440px',
          },
        },
        md: {
          dialog: {
            maxW: '480px',
          },
        },
        416: {
          dialog: {
            maxW: '416px',
          },
        },
        664: {
          dialog: {
            maxW: '664px',
          },
        },
        xl: {
          dialog: {
            maxW: '30%',
          },
        },
      },
    },
    Drawer: {
      baseStyle: {
        overlay: {
          bg: 'xblack.080',
        },
        dialog: {
          bg: 'surface',
        },
        footer: {
          borderTopWidth: 1,
          borderTopColor: 'gray.300',
          py: 3,
          paddingX: 4,
          justify: 'flex-end',
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
        },
      },
    },
    Menu: {
      baseStyle: {
        button: {
          borderRadius: 'md',
          h: 8,
          w: 6,
          _hover: {bg: 'gray.50'},
          _expanded: {bg: 'gray.50'},
          _focusVisible: {boxShadow: 'outline'},
        },
        list: {
          bg: 'surface',
          border: 'none',
          borderRadius: 'lg',
          py: 2,
          minW: '145px',
          shadow:
            '0 4px 6px 0 rgba(83, 86, 92, 0.24), 0 0 2px 0 rgba(83, 86, 92, 0.2)',
          '&:focus:not([data-focus-visible-added])': {
            shadow:
              '0 4px 6px 0 rgba(83, 86, 92, 0.24), 0 0 2px 0 rgba(83, 86, 92, 0.2)',
          },
        },
        item: {
          fontWeight: 500,
          px: 3,
          py: '1.5',
          _hover: {bg: 'gray.50'},
          _focus: {bg: 'gray.50'},
        },
        divider: {
          borderColor: 'gray.300',
          borderWidth: 1,
          my: '2',
        },
      },
    },
    Radio: {
      sizes: {
        lg: {
          h: '14',
        },
      },
      variants: {
        bordered: {
          container: {
            borderColor: 'gray.300',
            borderWidth: 1,
            borderRadius: 'md',
            px: '3',
            py: '2',
          },
        },
      },
    },
    Button: {
      baseStyle: {
        fontWeight: 500,
      },
      sizes: {
        md: {
          h: '8',
        },
        mdx: {
          h: '10',
        },
        lg: {
          h: '12',
          px: '3',
          borderRadius: 'lg',
          fontSize: '15px',
          fontWeight: 400,
        },
        lgx: {
          h: '14',
          px: '3',
          borderRadius: '14px',
          fontSize: '20px',
          fontWeight: 500,
        },
      },
      variants: {
        // Chakra's own, where the blue is under white text.
        solid: ({colorScheme}) =>
          colorScheme === 'blue'
            ? {
                bg: 'blue.solid',
                _hover: {
                  bg: 'blue.solidHover',
                  _disabled: {bg: 'blue.solid'},
                },
                _active: {bg: 'blue.solidHover'},
              }
            : {},
        // Red for what cannot be taken back (delete, terminate), blue otherwise.
        primary: ({colorScheme}) => {
          const color = colorScheme === 'red' ? 'red' : 'blue'
          return {
            bg: `${color}.solid`,
            color: 'white',
            borderRadius: 6,
            px: 4,
            _hover: {
              bg: `${color}.solidHover`,
              _disabled: {
                bg: `${color}.solid`,
              },
            },
            _active: {
              bg: `${color}.solidHover`,
            },
          }
        },
        secondary: {
          bg: 'blue.012',
          color: 'blue.500',
          borderRadius: 6,
          px: 4,
          _hover: {
            bg: 'blue.024',
            _disabled: {
              bg: 'gray.100',
            },
          },
          _active: {
            bg: 'blue.024',
          },
          _disabled: {
            bg: 'gray.100',
            color: 'gray.300',
          },
        },
        danger: {
          bg: 'red.solid',
          _hover: {
            bg: 'red.solidHover',
            _disabled: {
              bg: 'red.solid',
            },
          },
          _focus: {
            ring: 2,
            ringColor: 'red.050',
          },
          _active: {
            bg: 'red.solidHover',
          },
        },
        primaryFlat: {
          bg: 'transparent',
          color: 'brandBlue.500',
          borderRadius: 8,
        },
        secondaryFlat: {
          bg: 'transparent',
          color: 'muted',
          borderRadius: '8',
          _disabled: {
            color: 'gray.300',
          },
        },
        tab: {
          color: 'muted',
          borderRadius: '6',
          h: '8',
          px: '4',
          _hover: {
            bg: 'gray.50',
            color: 'blue.500',
          },
          _selected: {
            bg: 'gray.50',
            color: 'blue.500',
          },
          _active: {
            bg: 'gray.50',
            color: 'blue.500',
          },
        },
      },
    },
    Input: {
      sizes: {
        md: {
          field: {
            h: 8,
            px: 3,
            borderRadius: 'md',
            fontSize: 'md',
          },
        },
        lg: {
          field: {
            h: 12,
            px: 3,
            borderRadius: 'lg',
            fontSize: '15px',
          },
        },
      },
      variants: {
        outline: {
          field: {
            borderColor: 'gray.300',
            _hover: {
              borderColor: 'gray.300',
            },
            _placeholder: {
              color: 'muted',
            },
            _disabled: {
              bg: 'gray.50',
              color: 'muted',
              '-webkit-text-fill-color': 'rgb(var(--idena-muted))',
              opacity: 1,
            },
            _readOnly: {
              bg: 'gray.50',
              color: 'muted',
              '-webkit-text-fill-color': 'rgb(var(--idena-muted))',
            },
          },
        },
      },
    },
    NumberInput: {
      sizes: {
        md: {
          field: {
            h: 8,
            px: 3,
          },
        },
      },
      variants: {
        outline: {
          field: {
            borderColor: 'gray.300',
            _hover: {
              borderColor: 'gray.300',
            },
            _placeholder: {
              color: 'muted',
            },
            _disabled: {
              bg: 'gray.50',
              color: 'muted',
              '-webkit-text-fill-color': 'rgb(var(--idena-muted))',
              opacity: 1,
            },
          },
        },
      },
    },
    Textarea: {
      sizes: {
        md: {
          px: 3,
          py: 2,
          minH: '16',
        },
      },
      variants: {
        outline: {
          borderColor: 'gray.300',
          _hover: {
            borderColor: 'gray.300',
          },
          _placeholder: {
            color: 'muted',
          },
        },
      },
    },
    Select: {
      // Chakra's light mode paints the box and its options white: the surface follows the theme.
      baseStyle: {
        field: {
          bg: 'surface',
          '> option, > optgroup': {
            bg: 'surface',
          },
        },
      },
      sizes: {
        md: {
          field: {
            px: '2',
          },
        },
      },
    },
    FormError: {
      baseStyle: {
        text: {
          fontSize: 'md',
          lineHeight: '4',
        },
        icon: {
          boxSize: '3',
          marginEnd: '1',
        },
      },
    },
    Table: {
      baseStyle: {
        table: {
          fontVariantNumeric: 'normal',
          width: '100%',
        },
      },
      sizes: {
        md: {
          td: {
            px: 3,
            py: 2,
            lineHeight: 'inherit',
          },
        },
      },
    },
    Alert: {
      variants: {
        validation: ({colorScheme}) => ({
          container: {
            bg: `${colorScheme}.solid`,
            color: 'white',
            borderRadius: 'lg',
            boxShadow:
              '0 3px 12px 0 rgba(255, 102, 102, 0.1), 0 2px 3px 0 rgba(255, 102, 102, 0.2)',
            px: '4',
            py: '1',
            minH: '42px',
          },
          title: {
            fontSize: 'md',
            fontWeight: 400,
            lineHeight: '5',
            marginEnd: ['2', '6'],
            maxW: ['48', 'none'],
          },
          description: {
            lineHeight: '5',
          },
          icon: {
            flexShrink: 0,
            marginEnd: '3',
            w: '5',
            h: '5',
          },
          spinner: {
            flexShrink: 0,
            marginEnd: '3',
            w: '5',
            h: '5',
          },
        }),
      },
    },
    Form: {
      baseStyle: {
        container: {
          px: 'px',
          pb: 'px',
        },
      },
    },
  },
}

export function rem(value) {
  return `${value / 16}rem`
}
