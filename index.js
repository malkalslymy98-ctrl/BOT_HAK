// index.js
const { Client, GatewayIntentBits, Partials, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require('discord.js');
require('dotenv').config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel]
});

const CONFIRM_TIMEOUT = 30_000; // 30s

function hasAdminPermission(member) {
  if (!member) return false;
  // Owner of guild OR has Administrator
  return member.guild?.ownerId === member.id || member.permissions?.has(PermissionFlagsBits.Administrator);
}

function botHasPermissions(guild, ...perms) {
  const me = guild.members.me;
  if (!me) return false;
  return me.permissions.has(perms);
}

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName, guild, member } = interaction;
  if (!guild) return interaction.reply({ content: 'يعمل فقط داخل السيرفرات.', ephemeral: true });

  // عام: تحقق صلاحيات المستخدم
  if (!hasAdminPermission(member)) {
    return interaction.reply({ content: 'ممنوع. مطلوب أن تكون Owner أو لديك صلاحية Administrator.', ephemeral: true });
  }

  // Handler عام للتأكيد (زرين نعم / لا)
  async function askConfirmation(promptText) {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('confirm_yes').setLabel('نعم').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('confirm_no').setLabel('لا').setStyle(ButtonStyle.Secondary)
    );
    await interaction.reply({ content: promptText, components: [row], ephemeral: true });
    try {
      const reply = await interaction.channel.awaitMessageComponent({
        filter: i => i.user.id === member.id && (i.customId === 'confirm_yes' || i.customId === 'confirm_no'),
        componentType: ComponentType.Button,
        time: CONFIRM_TIMEOUT
      });
      await reply.deferUpdate();
      return reply.customId === 'confirm_yes';
    } catch (e) {
      // Timeout or error
      try { await interaction.editReply({ content: 'انتهى وقت التأكيد أو حصل خطأ. الإجراء ملغي.', components: [] }); } catch {}
      return false;
    }
  }

  // أمر: حذف كل القنوات
  if (commandName === 'delete_all_channels') {
    if (!botHasPermissions(guild, PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({ content: 'البوت بحاجة لصلاحية Manage Channels لحذف القنوات.', ephemeral: true });
    }
    const confirmed = await askConfirmation('أكيد تريد حذف كل القنوات؟ هذا لا يمكن التراجع عنه. اضغط نعم للتأكيد.');
    if (!confirmed) return; // تم الإلغاء
    await interaction.editReply({ content: 'جاري حذف القنوات... (سأبذل جهدي)', components: [] });
    const channels = guild.channels.cache.filter(ch => ch.deletable);
    for (const channel of channels.values()) {
      try { await channel.delete('Bulk delete by admin command'); } catch (err) { console.warn('فشل بحذف قناة:', channel.id, err?.message); }
    }
    await interaction.followUp({ content: `تم محاولة حذف ${channels.size} قناة (تم تخطي غير القابلة للحذف).`, ephemeral: true });
    return;
  }

  // أمر: إنشاء قنوات
  if (commandName === 'create_channels') {
    const name = interaction.options.getString('name', true);
    const count = interaction.options.getInteger('count', true);

    if (!botHasPermissions(guild, PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({ content: 'البوت بحاجة لصلاحية Manage Channels لإنشاء القنوات.', ephemeral: true });
    }
    if (count < 1 || count > 150) {
      return interaction.reply({ content: 'العدد لازم بين 1 و 150.', ephemeral: true });
    }

    const confirmed = await askConfirmation(`أكيد تبي تنشئ ${count} قناة باسم "${name}"؟`);
    if (!confirmed) return;

    await interaction.editReply({ content: `جاري إنشاء ${count} قناة...`, components: [] });
    const created = [];
    for (let i = 1; i <= count; i++) {
      const channelName = count === 1 ? name : `${name}-${i}`;
      try {
        const ch = await guild.channels.create({ name: channelName, type: 0 /* GuildText */ , reason: `Created by ${member.user.tag}` });
        created.push(ch);
      } catch (err) {
        console.warn('فشل إنشاء قناة:', channelName, err?.message);
      }
    }
    await interaction.followUp({ content: `انتهى. تم إنشاء ${created.length} قناة (مطلوب Manage Channels).`, ephemeral: true });
    return;
  }

  // أمر: إيفاد رسالة في كل القنوات
  if (commandName === 'broadcast') {
    const message = interaction.options.getString('message', true);

    if (!botHasPermissions(guild, PermissionFlagsBits.SendMessages)) {
      return interaction.reply({ content: 'البوت لا يملك صلاحية إرسال رسائل (Send Messages).', ephemeral: true });
    }

    const confirmed = await askConfirmation('أكيد تبعث نفس الرسالة في كل القنوات اللي أقدر أرسل فيها؟');
    if (!confirmed) return;

    await interaction.editReply({ content: 'جاري نشر الرسالة في القنوات... (راح أخذ شوي)', components: [] });

    const channels = guild.channels.cache.filter(ch => ch.isTextBased() && ch.permissionsFor(guild.members.me).has(PermissionFlagsBits.SendMessages));
    let sent = 0;
    for (const ch of channels.values()) {
      try {
        await ch.send({ content: message });
        sent++;
        // تأخير بسيط لتجنب ratelimit الكبير
        await new Promise(r => setTimeout(r, 700));
      } catch (err) {
        console.warn('فشل بإرسال رسالة في:', ch.id, err?.message);
      }
    }
    await interaction.followUp({ content: `انتهى. أرسلت الرسالة في ${sent} قناة.`, ephemeral: true });
    return;
  }

  // أمر: حظر الجميع
  if (commandName === 'ban_all') {
    if (!botHasPermissions(guild, PermissionFlagsBits.BanMembers)) {
      return interaction.reply({ content: 'البوت بحاجة لصلاحية Ban Members لحظر الأعضاء.', ephemeral: true });
    }

    const confirmed = await askConfirmation('تحذير: سيتم محاولة حظر جميع الأعضاء غير المحميين (سيتم تجاهل الأونر، البوتات، والأدمن). أكيد؟');
    if (!confirmed) return;

    await interaction.editReply({ content: 'جاري محاولة حظر الأعضاء... (سأستثني الأونر، البوتات، والأعضاء أصحاب صلاحيات إدارة).', components: [] });

    const members = await guild.members.fetch();
    let banned = 0;
    for (const m of members.values()) {
      try {
        // استثناءات: owner، البوت نفسه، المستخدم الذي طلب، أي عضو لديه Administrator أو ManageGuild
        if (m.user.bot) continue;
        if (m.id === guild.ownerId) continue;
        if (m.id === member.id) continue;
        if (m.permissions.has(PermissionFlagsBits.Administrator)) continue;

        await guild.bans.create(m.id, { reason: `Bulk ban by ${member.user.tag}` });
        banned++;
        // تأخير بسيط
        await new Promise(r => setTimeout(r, 1000));
      } catch (err) {
        console.warn('فشل بحظر:', m.id, err?.message);
      }
    }

    await interaction.followUp({ content: `انتهى. محاولة حظر ${banned} عضو.` , ephemeral: true });
    return;
  }
});

client.login(process.env.TOKEN);
