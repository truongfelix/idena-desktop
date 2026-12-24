# Changelog

What changed in each release of this app, newest first. The packages are on the
[releases page](https://github.com/truongfelix/idena-desktop/releases). At a release, "Next" takes its number and date,
and its text goes in the release's "What's new".

## 0.48.0 - 2026-12-24

### New
- **Sending iDNA: a review first.** Continue shows the whole address, the amount, the estimated fee and what is left; only
  Send, there, sends. It warns when you never sent to this address before, and more strongly when the address only looks
  like one you used.
- **Reminders.** While the app runs, its window closed or not, it tells you of the validation (a day before, an hour before
  and at its start), of missing flips, of a node that no longer answers and of mining that stopped. Each has its switch in
  Settings.
- **A checked key backup.** My Idena asks for a backup of your private key until you have checked one: the app opens the
  code you saved with its password and compares its address with yours. Nothing leaves the app.
- **Social: a new look.** The feed has tabs (Latest, Following, Popular, Newest), loads more as you scroll and keeps new
  posts behind a button. In a wide window, a column shows active topics, people to follow and popular posts. The profile
  page is new, and threads are joined by lines that fold.
- **Social: pictures, videos and sounds.** Several pictures form a gallery, and a click opens one over the window. Files can
  be pasted or dropped into a post. Private messages show their pictures, videos and sounds.
- **Social: mentions and likes in conversations.** @ offers names as you type, and a post that names you notifies you. A
  message can be liked with ❤️, as on the website.
- **Every text in 22 languages.** The newer parts of the app were in English in most of them. These are machine
  translations: tell us what reads wrong.
- **The validation with the keyboard alone**, from the first flip to the last report.
- **Agents: To approve has its own tab.** Above each reply, like and tip, the post it goes to; above a private message, the
  last ones of the conversation, with a link to open it in Social. A post deleted since can only be declined.
- **Agents: made in four steps.** New agent asks what it should do, which model does the work, shows the settings and lets
  you try it before it is kept. Four jobs are ready-made: reply to people who tag you, a weekly post, your flips, and the
  validation. Each asks you before it publishes anything. Or start empty.
- **Agents: a clearer page.** An agent's page has four tabs: Job, When it runs, Model and Activity. It shows only what the
  agent may do; Add an action lists the rest. A line at the top says what is missing before it can work. Duplicate makes
  a copy, off.
- **Agents: Save.** Your changes to an agent are kept when you click Save. Leaving its page with changes asks first; a
  validation that begins does not wait, and your changes are still there after it. Closing the app drops them.
- **Agents: Try it.** Beside the settings, the model answers the posts of the last 24 hours, or writes a flip story, or
  takes the practice flips, with the settings as they are on the page. Nothing is sent. Each answer shows the post, why
  it would not be done, and a button to the setting to change. Run now stays, for a real run.
- **Agents: a limit for what one does alone.** An agent that spends iDNA alone needs a limit of iDNA a day, for the action
  or for all together, before it can be turned on. Until now it was turned on and did nothing.
- **Oracle votings and ads are one section.** Ads are reviewed by oracle votings: one link in the sidebar, Oracles, now
  opens both, side by side.
- **Contacts are in Social.** The people you invited, and the button to invite, are a tab of Social: each contact has its
  page, with their profile and Message. Nothing is sent while the node syncs.
- **One private name per person.** The name you give someone is the same in Contacts and in the rest of Social. The names
  of people who joined move there by themselves; where the two differed, the one given in Social stays.
- **Social: addresses in a text.** @ and an account's address, or the address alone, open its profile, as @name does.
  Someone who writes @ and your address notifies you.
- **Social: links.** An address written without https://, such as idena.io/guide or www.idena.io, is a link too. A long
  one shows on one line; the whole address is under the pointer.
- **Social: videos and sounds play in the feed.** A click on ▶ plays them where they are, without opening the post. A
  video pauses when you scroll past it. Nothing is downloaded before the click. Small pictures show larger.
- **Social: drafts are kept.** A post or answer you have not finished, with its pictures, videos and sounds, is still in
  the editor after you close the app. Discard it starts afresh.
- **Social: links to posts.** The link under a post copies its page on the Idena Social website, for anyone to open. A
  click on such a link in a text opens the post in the app.
- **Social: saved posts.** The bookmark under a post saves it for later, for you alone. Your saved posts open from the
  bookmark on your profile or in Social settings, and are in the export of your lists.
- **Social settings on one page.** The ⚙ of your profile opens them in groups, as on the phone: who you follow, what is
  muted and hidden, how posts show, and the export and import of your lists, which was behind ⓘ.

### Fixed
- **Validation: the short answers go out in time.** With the question "Submit the answers" left open until the end of the
  short session, nothing was sent. The answers now go out by themselves, as they do without it.
- **Validation: opened again in the middle.** Flips on their way, the automatic submit and a submit in progress stopped for
  good when the app was closed and opened again. They now go on.
- **Profile.** Saving Edit profile after a slow or failed read could erase the bio and the picture.
- **Social.** An unlike waiting for its block could be sent, and paid, a second time.
- **Empty and failed pages.** They say what they are for or what went wrong, with a button to go on or try again, and the
  loading bars show again.
- **Lighter.** The app loads the language you use, not all of them.
- **Agents.** An agent that only runs when a post tags it, or at another event, never started before a first Run now.
- **Agents.** "At each validation" was offered to agents of Social and flips, which it never ran. It is no longer a choice:
  an agent that answers or reports in the validation runs there by itself.
- **Agents.** A run says what was not done because a text was too long, and is marked failed when all it did failed.
- **Ads.** Sending an ad to review could start its voting twice, and send the deposit twice.
- **Votings and ad reviews.** What you sent is remembered until a block holds it. Closing the app right after starting,
  funding, prolonging, finishing or ending a voting, or after a vote, no longer offers the same button again, which
  could send it, and its coins, twice.
- **Votes.** A vote is two transactions. When the app was closed between them, or the second one failed, the vote was
  paid but not counted: the app now sends the second one by itself.
- **Flips.** A flip already sent and waiting for its block could be sent a second time.
- **Votings.** A tab clicked while the list was still loading did nothing.
- **Votings.** Opened right after a start, the To Do list could say there were no votings while the sidebar counted
  some, forget which ones you had seen, or skip its first page.
- **Colours easier to read.** The blue of links and buttons is darker. Red, green, orange and purple texts are darker on the light theme and lighter on the dark
  one, and white text on a red or orange bar or button is readable.
- **Social.** The Human, Candidate and Suspended labels are darker on the light theme, and the scroll bar is softer on
  the dark one.
- **Red buttons.** Terminate, Delete, Remove and Reject are red as they were meant to be, not blue.
- **Votings.** The fee of a transaction with a tip is their sum, not the two numbers one after the other.
- The last English texts in the node download and update windows follow your language.
- The pop-up after a validation says "Not now" instead of "Cancel".

### Security
- axios 1.22.0 and domutils 4.1.2.

## 0.47.0 - 2026-12-17

- **Idena Social moved to its new contract (v7).** Idena Social switched contracts on 12 December, and its community moderation moved to a new contract too. The app now reads and writes them as the website does. Posts from before the switch stay where they were, read only: they can no longer be answered, liked or tipped. Posts that older apps still send to the old contract are hidden, as on the website.
- **Community moderation on its new contract (v3).** Community moderation moved to a new contract with Idena Social's switch; the app now follows it and reads its decisions from that contract's start. It is still off by default.
- **Unlike and delete.** A tap on ❤️ takes a like back. The ⋯ menu of your own new posts has Delete post…: the post leaves Idena Social for everyone, while copies stay on the chain. A deleted post that has answers reads "Post deleted by its author".
- **Tips with decimals**, such as 0.5 iDNA. Posts and messages no longer send any iDNA with them: only the fee is paid.
- **Messages in the website's new format.** A new conversation offers three kinds: Private (the default: only the people in it can read it, and who they are stays hidden), Private with the recipients shown, and Public. Your private conversations from before the switch carry on. The confirmation says who can read each kind.
- **Groups are conversations.** A new group is a private conversation of the people you pick, which the website shows too. Groups made before the switch stay readable, but can no longer get new messages.
- **Agents: when they run and what they read.** An agent runs on a calendar (every hour or every day are now calendar presets), at each validation, or only when you ask. Each run reads what is new since its last run, or a fixed window: the last hours or days you choose. Run now and Read again become Try a run: the app's own checks come first, the model is asked only when you click, what it proposes goes to To approve, and the next run still reads from where it stood. An agent's flip steps have a Try button of their own. When the model proposes nothing, it says why. Activity shows one block per run, every line in full, and an error whole with Copy.
- **The node is built with Go 1.26.12**, which fixes security issues in Go's network code.

## 0.46.2 - 2026-11-29

- **Autopilot keeps the model's answer on the last flip.** In a validation with Autopilot, the last flip of a session could be answered at random while the model was still thinking, and its answer was then dropped. Autopilot now waits for it.
- **Agents on a calendar.** An agent can run on a calendar, set as one sets a meeting: a first run, how it repeats (every few hours, days, weeks on chosen days, or months), when it ends, and what to do with a run missed while the app was closed (run it if late by less than a period you choose, or skip it). Its page lists its next three runs. Changing a calendar, turning an agent on, or resuming the agents never starts a run by itself.
- **Pages to open at each run.** An agent that may search the web and open pages can be given a list of pages to open at each run (up to 10). A page on a site outside its sites is not opened, and Activity says so.
- **The longest text, per agent.** Each agent sets the longest post, reply or message it writes (1,000 characters by default, up to 10,000). The model is told the limit, and a text refused for its length shows its length in Activity.
- **Shared agents come in ready.** An imported agent keeps the file's actions, limits and internet settings; it still comes in turned off until you turn it on. The import window shows each action's level, the sites and the pages it will open.

## 0.46.1 - 2026-11-28

### New
- **Agents.** A new Agents section: an agent has one Instructions text, the actions it may take (read or do, area by
  area of the app), and runs on a schedule or on an event. It can read, write, reply and tag on Social within daily
  limits, make a flip from start to end, and help before a validation with suggested Instructions and a practice
  test. Every text sent to the model is shown and can be edited. Nothing changes until you create an agent.
- **Idena Connect.** Settings > Idena Connect lists the websites this computer signed in to with Idena, and
  Disconnect ends a sign-in where the website allows it. The sign-in window names the website that receives the
  signature, says whether this account signed in there before, and warns in red when the sign-in was made for
  another website, or when you are sent on to another website after it.
- **My Idena and Wallets replace History.** My Idena shows the identity: its profile picture and name, status,
  stake, mining, and a timeline of its validations (results, rewards, penalties) and mining per epoch. Wallets lists
  every transaction of the address, page by page, with filters (Sent, Received, Contracts, Identity, Other). An old
  link to History opens the right page.
- **Social: up to five media in a post.** Pictures, videos and sounds, mixed. For each post you choose where the
  files are kept: stored by the network (the usual storage fee), or hosted by your own node, with no storage fee.
  Posts read before are read again for all their media.
- **Social: Community moderation, off by default.** Turned on in the Social settings, the app follows the Idena
  Social moderators' decisions: posts of a banned account and posts the moderators hid show as one line with the
  reason. Turned off, nothing is read from the moderation contract.
- **"Vouched" status.** An account vouched for by a validated member now shows "Vouched" next to its posts, likes,
  tips, in the lists and on My Idena, instead of "Not validated".

### Fixed
- **Sidebar.** A link stays marked on every page of its section (the Node and Advanced settings, a flip, a voting
  or an ad opened from its list).
- **Settings > Node.** The remote node's address and key sit right under "Connect to remote node"; the built-in
  node's settings move to Settings > Advanced.
- **Social topics.** The topic field no longer says the Idena Social website hides topic posts: it shows them now.
- **Translations.** The texts library is updated for a security advisory; every language reads as before.

### Node
- The built-in node is built from https://github.com/truongfelix/idena-go at 94cc96d, with Go 1.26.11: it gives the
  moderation contract's events to the app, and two nodes connected directly now exchange their peer lists whichever
  side opened the connection.

## 0.45.0 - 2026-11-22

### New
- **More incoming peers for a node behind a home router.** A node without an open port could only connect out, and
  sat at about one incoming peer. Nodes now tell each other about such nodes, by the address of a relay they hold,
  so other nodes can reach them through the relay and then open a direct connection where the routers allow it.
  Nodes of older versions do not take part and keep working as before.
- **No connections dropped at start.** The node no longer closes and reopens its connections a few seconds after it
  starts, relays included: a node behind a router keeps its relays from the start.

### Fixed
- **Validation: a tap on next no longer freezes the screen.** The validation was saved to disk at every change (an
  answer, a flip loaded, a tap on next); on a busy hard disk a tap could wait a second or more. It is now saved at
  most once a second, and at once when a session is submitted, the validation ends or the page closes.
- **Validation: answers refused for good no longer retry forever.** When the same identity had already sent its
  answers (from the web app, for example), the "Submit failed" dialog retried every 5 seconds with no end, even after
  the ceremony, and Quit did nothing. The app now moves on, the retries end, and Quit always quits.
- **Social: names and profile pictures come back.** If the feed opened in the first seconds after the node started,
  it could stay without names and pictures until a restart; it now asks again until the node answers.
- **Social: pictures no one has no longer hold up the app.** At most 4 pictures are read at once, and one not found
  is asked again later instead of given up for the whole session.

### Node
- The built-in node is built from https://github.com/truongfelix/idena-go at 3d9de06, with Go 1.26.11: the peer
  exchange and the start without dropped connections above, and no online-status attempt every 20 seconds for an
  identity that delegated to a pool (it was refused each time; no fee was paid).

## 0.44.0 - 2026-11-15

### New
- **Social: GIF, video, sound and voice notes.** In posts, replies and comments, "Image or video" and "Sound file"
  send a file as it is, under 900 KB: a moving GIF or WebP, an MP4 or WebM video, an MP3, M4A, Ogg or WebM sound.
  "Record" makes a voice note of up to 5 minutes. A video shows its first frame with a round play button; nothing
  plays by itself. An MP4 is sent without its detail boxes, where a phone writes the place a video was taken.
- **Social: the tabs stay on top.** The row of Feed, Messages, Notifications, Profile and Post stays in view while
  the page scrolls, and a round arrow brings a long page back to its top.
- **Validation: the app says when your answers cannot reach the network.** Before the short and the long answers go
  out, a node without connection is named: "Your node has no connection: your answers cannot reach the network".
  After the submit, success is shown only once the answers are in a block; until then the page says they are being
  submitted, and warns after 3 minutes with the time left.
- **Node status: Compacting, No peers, and the peers by direction.** The status top left says "Compacting" while the
  node tidies its database at start (this can take several minutes: do not close the app), and "No peers" in red
  after 30 seconds without any. Its tooltip counts the peers in, out and direct.
- **Router port: the node announces it at once.** With the router port open in Advanced settings, the node now tells
  the network the router's public address and that port right away; before, other nodes learned it 45 to 50 minutes
  later. Nothing is announced for a router behind another router or behind carrier-grade NAT.

### Fixed
- Validation: answers sent again while the node already holds them no longer end on the failure screen.
- Zoomed in, the sidebar scrolls: the versions and the update button at its bottom are no longer cut.

### Node
- The built-in node is built from https://github.com/truongfelix/idena-go at ca18b84, with Go 1.26.11: a check of
  a fork across a change of the online validators now follows them, and the node answers the app's new status and
  router port calls.

## 0.43.0 - 2026-11-10

### New
- **Flips: a control for each effect of the anti-AI noise.** On the protect step, under each protected picture:
  Mirror, Grain (20 to 40% of the picture's outline pixels recoloured from its own colours) and Color shift (20 to
  60 degrees). They start at what the automatic noise chose, each change makes the picture's noise again, and each
  picture keeps its own values in the draft. Regenerate draws new ones. The noise is never weaker than the app always
  made it: grain and colour shift stop at 20.
- **Flips: the automatic noise varies more.** It now draws a grain of 20 to 30% and a colour shift of 20 to 60
  degrees (before: always 20%, and 20 to 49 degrees), mirrored half the time.
- **Flips: the pictures of a frame stay editable.** Back from the protect or shuffle step, or in a draft opened
  again, the pictures you placed in a frame can still be selected, moved and resized: the draft keeps them.

### Fixed
- New flip opened right after the app starts no longer stays a blank page: it waits for your identity and for the
  node. A flip that still cannot be opened says so, with Try again.
- The nonsense picture gets its place once, when the editor opens: the story you built is no longer reordered on
  the way to the protect step.

### Node
- The built-in node is built from https://github.com/truongfelix/idena-go at f23eb89: go-jose 4.1.6 and
  klauspost/compress 1.20.2.

## 0.42.0 - 2026-11-03

### New
- **Dark theme.** Settings > General > Appearance: As the system (the default: the app follows your system's light
  or dark setting), Light or Dark.
- **Less memory for desktops that came from the official app.** Their node kept its IPFS data in an older store
  (Badger) that grew in memory, by up to a few GB, until the system could stop the app. At its first start the new
  node converts that store, once. On a hard disk this takes from a few minutes to about an hour, during which the
  node does not synchronize: the screen shows "Converting the IPFS data" with the progress and the time left. You
  can close the app meanwhile: the next start goes on from where it stopped. The conversion waits by itself while a
  validation is less than 4 hours away.
- **A power cut no longer stops the app.** A file the app was saving (a flip draft, for example) could be left
  damaged, and the app then showed only "Application error" at every start. Files are now saved so that a cut leaves
  the old version or the new one, and a file damaged anyway is put aside: the app starts without it and tells you
  what it held and where its copy is.
- **Social:** a bigger box to write a post; answering in a thread keeps the thread on screen, with the editor at the
  bottom.
- **Flips:** the picture search suggests the flip's keywords as ready searches.
- **Flips:** a "Keep proportions" box under the image editor's toolbar. Untick it to stretch a picture: its
  corners then change the width and the height apart, and handles in the middle of each side stretch one
  direction. The app remembers your choice.
- **Flips:** the image editor adds every picture (Add image: search on the web, a file, or paste) as a picture you
  can move, resize and stretch, filling the frame at first. The two buttons that put a picture in the background,
  where it could not be selected, are gone.
- **Flips:** a Brightness slider under the frame for the selected picture: darker or brighter, that picture only.
  Undo takes each change back, and Copy copies the picture as you see it.
- **Flips:** on the protect step, choose what the nonsense picture is made from: your own pictures, the picture
  search's, or both (the default). With your own pictures only, the app does not ask the search sites anything.

### Fixed
- Epoch numbers in History and the validation report are now those of scan.idena.io (they were one below).
- History shows the score of a validation your node skipped with a fast sync (for example when it was off during the
  ceremony), and of the ones before it.
- Flips "Missing on client" (made on another computer, or lost with the app's files) showed another flip's keywords,
  so a flip could look submitted twice. They now show their own keywords.
- A narrow window no longer pushes the screen below the sidebar.

### Node
- The built-in node is built from https://github.com/truongfelix/idena-go at 85cdb99, with Go 1.26.10: the IPFS
  conversion above, the History scores, the details of your own flips recorded in each validation (for a later
  version of the report), more detail in its log when it cannot read data from its peers, and golang.org/x/net and
  the other x/ modules updated.

### Security
- Electron 43.8.6, which carries Node.js 24.22.1 (the Node.js security release of 2026-10-21), with follow-redirects,
  undici and fast-uri updated.

## 0.41.2 - 2026-10-22

### New
- Wallet: Send iDNA takes an optional comment, like a bank transfer's reference (an invoice number, for example). The
  comment is public, stays on the chain, and raises the fee a little; 256 bytes at most.
- When the built-in node stops on its own, the troubleshooting screen now says why: a port another program holds, a
  node folder another node already uses, or a config file it cannot read, with the node's own last line below.

### Node
- The built-in node is built from https://github.com/truongfelix/idena-go at 73ab054, with Go 1.26.10 (a fix in its
  certificate checks). When you come from the official app, the conversion of its IPFS folder now also drops two
  settings the newer IPFS refuses.

### Security
- The SHA-256 list and the Linux `.deb` are signed with the release key.
- Next.js 16.4.1, which fixes two flaws in Next.js's own server. The app builds its pages in advance and runs no
  Next.js server, so they could not be reached in it; this is a precaution.
- The app still runs Electron 43.7.7 and still refuses Brotli-compressed replies (see v0.41.1). The move to an Electron
  with the fixed Node.js comes with the next release.

## 0.41.1 - 2026-10-22

### Security
- The app's own downloads and requests (node updates, app updates, the other services it reads) no longer accept
  Brotli-compressed replies, and a reply sent that way anyway is refused before it is read. The Node.js inside
  the app's Electron has a flaw in its Brotli decoder (CVE-2026-111497); this holds until an Electron with the
  fixed Node.js is out. Nothing else changes.

## 0.41.0 - 2026-10-22

### Social
- Group chats, as on the phone: the one who creates a group names it, adds or removes members and can renew its
  key; each message is encrypted with the key the members share, one transaction whatever the group's size. A
  removed member is told.
- Write to anyone: the Messages search takes a name, an @name, an address or a message code, followed or not.
  Your own message code now shows before your account's first transaction too.
- "Idena Social" in the texts.

### Language
- The whole interface in French.

### Node
- The node keeps its port: before, it moved to the next one after 2 minutes without peers, and an opened router
  port then had to follow it.
- A "Node port" setting in Advanced settings, for a second computer behind the same router. When the router says
  the port goes to another device, the Router port row names a free one and offers "Use port".
- Importing a node key right after a start now works (it waited for the node to finish starting).

### Other
- follow-redirects 1.16.1 (a security update of a package the app uses for its downloads).

## 0.40.0 - 2026-10-20

The first stable release.

For those coming from the official app: this build carries its own node, keeps the validation in progress across a
restart, has a practice validation, Idena Social with private messages, the History from your own node, a new flip
editor and an optional picture search, and node settings (peer level, connections, write buffers, direct peers,
router port). It calls almost no outside service: GitHub only if you let it tell you of new versions, and the picture
search only when you search.

### Node
- The bundled node has the latest idena-go fixes: evidence maps counted as the official node 1.1.2 does, a snapshot
  kept until a downloaded one matches its block header, a peer's sync height raised only from checked blocks, and a
  start refused on a stored consensus version the node cannot apply.
- Router port: while it is open, the row says that your node can help phones connect, and how to share its peer code.

### Social
- Names: the name an account claimed in the profiles contract comes first, with your own private name for it beside
  it, on posts, threads, notifications, the Following list and the people search.
- Popups for a new like or tip wait a few seconds for the author's name instead of showing a short address.
- After the built-in node restarts, Social reads on by itself instead of saying the node cannot read idena.social.
- Messages: answering a conversation marks what came before as read, and a profile imported on this computer no
  longer shows all its past messages as unread.

### Flips
- The picture search shows each source's pictures as they come, and asks Openverse and Wikimedia (DuckDuckGo no
  longer answered).

## 0.40.0-beta.4 - 2026-10-17

### Tells of new versions, once you turn it on
- The app can tell you of a new release, with its note: it asks once ("Tell you of new versions?"), and the choice
  is in Settings › General › Updates. While it is off, nothing is sent to GitHub. Betas count while no stable
  release exists.
- Users of v0.40.0-beta.3 or older install this version by hand: their app does not see betas.

### Node reports and automatic restart
- When the built-in node stops answering for 5 minutes, the app writes a node report (the end of its log and, except
  on Windows, its goroutines; no key) and restarts it, at most 3 times in 6 hours.
- Settings › Node › Advanced settings › Node reports: the last restart, "Make a report" and "Save the last report".

### Social
- The Social news (activity on your posts, unread conversations, vouch offers) shows on the app's icons, also with
  the window closed to the tray: a count on the dock (macOS) or launcher (Linux), a dot on the taskbar button
  (Windows), a dot on the tray icon with the count in its tooltip.
- Post cards: the feed shows a topic post's author with the topic as its tag; the like and tip counts open who liked
  and tipped; your own posts have no Tip button.
- The Feed page no longer scrolls sideways, and the pictures in a thread are at their size again.

### The way back
- A list keeps its place when you come back to it; the feed's search and a profile's list come back too.
- The post editor is a step of the history: the way back closes it, its text kept.
- Close buttons go back to the page you came from. Alt+Left / Alt+Right (Cmd+[ / Cmd+] on macOS) and, on Windows, the
  mouse's back and forward buttons.

### A note from the dev
- The banner rotates the approved ads and "A note from the dev", as in the phone app: who builds this app (community
  work, not the original Idena team, same chain), its repositories (idena-go, idena-desktop, idena-mobile,
  idena-profile) and the community links.

## 0.40.0-beta.3 - 2026-10-17

The desktop now has the same Social and profile features as the phone app (v0.2.0-beta.21).

### Social, organised as on the phone
- Four tabs: Feed, Messages, Notifications and Profile, each with its badge.
- The Feed's filter sits at the end of the search bar: all posts, or the people and topics you follow; the order
  (latest activity, newest, most liked, commented or tipped) and the period. The feed opens on the latest activity.
- Bigger text and pictures; a post shows 8 lines in the lists.
- Topics (r/name) with their own page, a Following page, private messages, tips with decimals.

### Public profiles
- Public names, bios, pictures and Trust, kept in the profiles contract
  `0xd558483330925f169bbe692d8ea15b2faa83c17f` (source and tests: https://github.com/truongfelix/idena-profile).
  An account without an identity can take part as a vouched member of a validated one.
- A profile's header counts its people: trusted by, Trusts given, members, invitees; each opens its list.
  "Trusted by" shows the identities and the vouched members apart.
- Your own Members page: the members you vouch for (End), and the offers waiting for an answer (Withdraw).
  A vouch offered to you shows in Notifications, with Accept and Decline.
- Your own Invitees page: terminate an invitation still at Invite or Candidate, outside the validation, its fee
  shown first.
- An action on a profile waits for its block before it can be sent again, so a second Trust no longer pays a fee
  for nothing; a line under Social's title lists what waits.
- Oracle votings show the author's name.

### What you see, your choice
- Mute an account, block an account or a topic, hide a post, hide posts with chosen words, and "Pictures in posts"
  (show, click to show, or hide). All kept on this computer only, each undone in Social settings.
- Export and import these lists as one file (version 4), the same file as the phone app's.

### Node, sync and ads
- The bundled node is built from https://github.com/truongfelix/idena-go at 32b787c.
- The node updater downloads the latest release when the bundled node is older.
- The sync screen names the fast sync's steps, and its peer count follows the node again after a failed call.
- Ads: a rejected ad comes back as a new draft, a campaign can be removed, the competing ads are shown, with the
  picture size and the review fees.

## 0.40.0-beta.2 - 2026-10-12

The first build published here.
