// deploy-commands.js
const { REST, Routes, ApplicationCommandType, ApplicationCommandOptionType } = require('discord.js');
require('dotenv').config();

const commands = [
  {
    name: 'delete_all_channels',
    description: 'يحذف كل الرومات (يتطلب تأكيد).',
    type: ApplicationCommandType.ChatInput,
  },
  {
    name: 'create_channels',
    description: 'ينشئ عدد رومات باسم محدد (يتطلب تأكيد).',
    type: ApplicationCommandType.ChatInput,
    options: [
      { name: 'name', description: 'الاسم الأساسي للروم', type: ApplicationCommandOptionType.String, required: true },
      { name: 'count', description: 'عدد الرومات', type: ApplicationCommandOptionType.Integer, required: true }
    ]
  },
  {
    name: 'broadcast',
    description: 'يرسل رسالة واحدة في كل الرومات التي يمكن للبوت الإرسال فيها (يتطلب تأكيد).',
    type: ApplicationCommandType.ChatInput,
    options: [
      { name: 'message', description: 'النص للإرسال', type: ApplicationCommandOptionType.String, required: true }
    ]
  },
  {
    name: 'ban_all',
    description: 'يحظر كل الأعضاء (يتطلب تأكيد).',
    type: ApplicationCommandType.ChatInput,
  }
];

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

(async () => {
  try {
    console.log('بدأ تسجيل الأوامر...');
    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: commands }
    );
    console.log('تم تسجيل الأوامر بنجاح.');
  } catch (err) {
    console.error('خطأ بتسجيل الأوامر:', err);
  }
})();
