import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const connectionString = process.env.CHAT_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error('CHAT_DATABASE_URL or DATABASE_URL must be set');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }, { schema: 'chat' }) });

// tag = seed position (1-based) as 2 digits, repeated 32x. Same as fake server.
const testTag = (id: number) => String(id).padStart(2, '0').repeat(32);

const userSeeds: readonly (readonly [string, string, string | null])[] = [
  ['Sara Benali', 'Frontend mentor', 'Reviewing PRs'],
  ['Omar Tazi', 'Security lead', 'Writing CTF challenges'],
  ['Lina Haddad', 'Full-stack student', 'Building the chat page'],
  ['Youssef Amrani', 'Backend student', 'Learning NestJS'],
  ...Array.from({ length: 20 }, (_, i): readonly [string, string, string | null] => [
    `Student ${String(i + 5).padStart(2, '0')}`,
    'Student',
    null,
  ]),
];

const guildSeeds = [
  { name: 'Web Dev Guild', owner: 'Sara Benali', members: ['Sara Benali', 'Omar Tazi', 'Lina Haddad'] },
  { name: 'Security Lab', owner: 'Omar Tazi', members: ['Omar Tazi', 'Sara Benali', 'Youssef Amrani'] },
] as const;

const roomSeeds = [
  ['Web Dev Guild', 'general', 'Anything about the web track'],
  ['Web Dev Guild', 'react-help', 'Stuck on React? Ask here'],
  ['Security Lab', 'general', 'Security news and questions'],
  ['Security Lab', 'ctf-prep', 'Training for the next CTF'],
] as const;

const REACT_FIX =
  'StrictMode mounts twice on purpose. Clean up your effect:\n```js\nuseEffect(() => {\n    const id = setInterval(tick, 1000);\n    return () => clearInterval(id);\n}, []);\n```';

// [guild, room, author, content, replyToContent?]
const messageSeeds: readonly (readonly [string, string, string, string, string?])[] = [
  ['Web Dev Guild', 'general', 'Sara Benali', 'Welcome to the **Web Dev Guild**! Say hi 👋'],
  ['Web Dev Guild', 'general', 'Lina Haddad', 'Who has the slides from yesterday?'],
  ['Web Dev Guild', 'general', 'Omar Tazi', 'They are in the shared drive, folder week-3.', 'Who has the slides from yesterday?'],
  ['Web Dev Guild', 'react-help', 'Lina Haddad', 'Why does my effect run twice in dev?'],
  ['Web Dev Guild', 'react-help', 'Sara Benali', REACT_FIX],
  ['Web Dev Guild', 'react-help', 'Lina Haddad', 'That fixed it, thanks!'],
  ['Security Lab', 'general', 'Omar Tazi', 'Reminder: never commit secrets, rotate them if you do.'],
  ['Security Lab', 'general', 'Youssef Amrani', 'Is there a checklist for the security review?'],
  ['Security Lab', 'ctf-prep', 'Omar Tazi', 'Practice box is up, first flag is easy.'],
  ['Security Lab', 'ctf-prep', 'Sara Benali', 'On it after lunch.'],
];

const dmSeeds = [
  ['Sara Benali', 'Omar Tazi', 'Can you review my CORS change?'],
  ['Omar Tazi', 'Sara Benali', 'Sure, send me the PR.'],
  ['Omar Tazi', 'Sara Benali', 'Looks good, one comment on the origin list.'],
] as const;

const friendSeeds = [
  ['Sara Benali', 'Omar Tazi'],
  ['Sara Benali', 'Lina Haddad'],
] as const;

type Ids = Map<string, bigint>;

async function upsertUser(username: string, roleTitle: string, currentActivity: string | null) {
  const position = userSeeds.findIndex(([name]) => name === username) + 1;
  return prisma.user.upsert({
    where: { username },
    update: { userTagId: testTag(position), roleTitle, currentActivity },
    create: { username, userTagId: testTag(position), roleTitle, currentActivity },
  });
}

async function upsertGuild(name: string, ownerId: bigint) {
  const existing = await prisma.guild.findFirst({ where: { name } });
  if (existing) return prisma.guild.update({ where: { guildId: existing.guildId }, data: { ownerId } });
  return prisma.guild.create({ data: { name, ownerId, memberCount: 0 } });
}

async function upsertRoom(guildId: bigint, name: string, topic: string) {
  const existing = await prisma.channel.findFirst({ where: { guildId, name } });
  if (existing) return prisma.channel.update({ where: { channelId: existing.channelId }, data: { topic, type: 'TEXT' } });
  return prisma.channel.create({ data: { guildId, name, topic, type: 'TEXT' } });
}

async function addMember(guildId: bigint, userId: bigint) {
  await prisma.member.upsert({
    where: { guildId_userId: { guildId, userId } },
    update: {},
    create: { guildId, userId },
  });
}

async function addRoomMessage(
  channelId: bigint,
  authorId: bigint,
  content: string,
  createdAt: Date,
  replyToId: bigint | null,
) {
  const existing = await prisma.message.findFirst({ where: { channelId, authorId, content } });
  if (existing) {
    if (replyToId && existing.replyToId !== replyToId) {
      return prisma.message.update({ where: { messageId: existing.messageId }, data: { replyToId } });
    }
    return existing;
  }
  return prisma.message.create({ data: { channelId, authorId, content, createdAt, replyToId } });
}

async function addFriendship(a: bigint, b: bigint) {
  for (const [userId, friendId] of [[a, b], [b, a]]) {
    await prisma.friendship.upsert({
      where: { userId_friendId: { userId, friendId } },
      update: {},
      create: { userId, friendId },
    });
  }
}

async function upsertDm(a: bigint, b: bigint) {
  const [userA, userB] = a < b ? [a, b] : [b, a];
  const dm = await prisma.directChannel.upsert({
    where: { userA_userB: { userA, userB } },
    update: {},
    create: { userA, userB },
  });
  for (const userId of [userA, userB]) {
    await prisma.directChannelMember.upsert({
      where: { channelId_userId: { channelId: dm.channelId, userId } },
      update: {},
      create: { channelId: dm.channelId, userId },
    });
  }
  return dm;
}

async function addDmMessage(dmChannelId: bigint, authorId: bigint, content: string, createdAt: Date) {
  const existing = await prisma.message.findFirst({ where: { dmChannelId, authorId, content } });
  return existing ?? prisma.message.create({ data: { dmChannelId, authorId, content, createdAt } });
}

async function main() {
  // users
  const users: Ids = new Map();
  for (const [username, roleTitle, activity] of userSeeds) {
    users.set(username, (await upsertUser(username, roleTitle, activity)).userId);
  }
  const uid = (name: string) => users.get(name)!;

  // guilds + members
  const guilds: Ids = new Map();
  for (const g of guildSeeds) {
    const guild = await upsertGuild(g.name, uid(g.owner));
    guilds.set(g.name, guild.guildId);
    for (const m of g.members) await addMember(guild.guildId, uid(m));
    await prisma.guild.update({
      where: { guildId: guild.guildId },
      data: { memberCount: await prisma.member.count({ where: { guildId: guild.guildId } }) },
    });
  }

  // rooms
  const rooms: Ids = new Map();
  for (const [guildName, roomName, topic] of roomSeeds) {
    const room = await upsertRoom(guilds.get(guildName)!, roomName, topic);
    rooms.set(`${guildName}:${roomName}`, room.channelId);
  }

  // room messages (spread over last 3h, 12 min apart)
  const start = Date.now() - 3 * 60 * 60 * 1000;
  const byContent: Ids = new Map();
  for (const [i, [guildName, roomName, author, content, replyTo]] of messageSeeds.entries()) {
    const message = await addRoomMessage(
      rooms.get(`${guildName}:${roomName}`)!,
      uid(author),
      content,
      new Date(start + (i + 1) * 12 * 60 * 1000),
      replyTo ? byContent.get(replyTo) ?? null : null,
    );
    byContent.set(content, message.messageId);
  }

  // reactions: 👍 from Sara + Omar on "That fixed it, thanks!"
  const fixed = byContent.get('That fixed it, thanks!');
  if (fixed) {
    for (const name of ['Sara Benali', 'Omar Tazi']) {
      await prisma.reaction.upsert({
        where: { messageId_userId_emoji: { messageId: fixed, userId: uid(name), emoji: '👍' } },
        update: {},
        create: { messageId: fixed, userId: uid(name), emoji: '👍' },
      });
    }
  }

  // friendships (both directions)
  for (const [a, b] of friendSeeds) await addFriendship(uid(a), uid(b));

  // Sara <-> Omar DM
  const dm = await upsertDm(uid('Sara Benali'), uid('Omar Tazi'));
  const dmStart = Date.now() - 60 * 60 * 1000;
  const dmIds: bigint[] = [];
  for (const [i, [author, , content]] of dmSeeds.entries()) {
    const m = await addDmMessage(dm.channelId, uid(author), content, new Date(dmStart + i * 12 * 60 * 1000));
    dmIds.push(m.messageId);
  }
  // Sara read up to Omar's 1st reply (1 unread). Omar read everything.
  await prisma.directChannelMember.update({
    where: { channelId_userId: { channelId: dm.channelId, userId: uid('Sara Benali') } },
    data: { lastReadMessageId: dmIds[1] },
  });
  await prisma.directChannelMember.update({
    where: { channelId_userId: { channelId: dm.channelId, userId: uid('Omar Tazi') } },
    data: { lastReadMessageId: dmIds[2] },
  });

  console.log(
    `Seeded ${users.size} users, ${guilds.size} guilds, ${rooms.size} rooms, ` +
      `${messageSeeds.length} room messages, ${dmSeeds.length} DM messages, ${friendSeeds.length} friendships.`,
  );
  console.log(`Sara tag: ${testTag(1)}`);
  console.log(`Omar tag: ${testTag(2)}`);
  console.log(`DM channel id: ${dm.channelId}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());