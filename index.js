// ============================================================================
// CÓDIGO COMPLETO FINAL & INTEGRADO (HELLFIRE E-SPORTS - LAYOUT LIMPO E PADRONIZADO)
// ============================================================================

const {
    Client,
    GatewayIntentBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    ChannelType,
    PermissionFlagsBits,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder
} = require('discord.js');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const { GoogleAuth } = require('google-auth-library');

// Importações dos módulos modularizados
const { limitesFila, filasMistas } = require('./config/queues');
const {
    handleButtonInteraction,
    enviarPainelAcoesMediador,
    processarComandosSala,
    processarMensagemPagamentoPG,
    carregarStats,
    obterPerfilJogador,
    montarEmbedPerfil
} = require('./handlers/buttonHandler');
const { salvarPixNoGitHub } = require('./utils/github');

const PORT = process.env.PORT || 10000;
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('HELLFIRE E-SPORTS bot rodando normal e ativo!\n');
});

server.listen(PORT, () => {
    console.log(`Servidor HTTP ouvindo na porta ${PORT}`);
});

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

const confirmadosPartida = new Map();
let filaMediadores = [];
let pixConfig = {};
global.statsJogadores = carregarStats();

// Link direto (URL) do GIF/card da HELLFIRE E-SPORTS (formato wide para exibição grande no embed)
const GIF_HELLFIRE_IMAGEM = 'https://i.postimg.cc/d0DmLgzb/video-editado-5s-60fps-wide-ezgif-com-video-to-gif-converter.gif';
const GIF_HELLFIRE_THUMBNAIL = GIF_HELLFIRE_IMAGEM;
const GIF_SAMURAI_THUMBNAIL = GIF_HELLFIRE_IMAGEM;

// Emojis personalizados padronizados
const EMOJI_COROA = '<a:jogadores:1545612976877346826>';
const EMOJI_FORMATO = '<a:formato:1545612907763728424>';
const EMOJI_MOEDAS = '<a:moedas:1545612654746411048>';

// ==========================================
// GOOGLE MEET VIA GOOGLE CALENDAR API (.tela)
// ==========================================
const GOOGLE_KEY_PATH = path.join(__dirname, 'config', 'bot-meet-517722-f0570fb1e88b.json');
const GOOGLE_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || 'primary';

function criarGoogleAuth() {
    const scopes = ['https://www.googleapis.com/auth/calendar'];

    if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
        const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
        return new GoogleAuth({
            credentials,
            scopes
        });
    }

    return new GoogleAuth({
        keyFile: GOOGLE_KEY_PATH,
        scopes
    });
}

async function criarLinkGoogleMeet(tituloEvento = 'Sala HELLFIRE E-SPORTS') {
    const auth = criarGoogleAuth();
    const authClient = await auth.getClient();
    const calendar = google.calendar({ version: 'v3', auth: authClient });

    const agora = new Date();
    const fim = new Date(agora.getTime() + 60 * 60 * 1000);

    const evento = await calendar.events.insert({
        calendarId: GOOGLE_CALENDAR_ID,
        conferenceDataVersion: 1,
        requestBody: {
            summary: tituloEvento,
            start: { dateTime: agora.toISOString() },
            end: { dateTime: fim.toISOString() },
            conferenceData: {
                createRequest: {
                    requestId: `meet-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
                    conferenceSolutionKey: { type: 'hangoutsMeet' }
                }
            }
        }
    });

    const entryPointVideo = evento.data.conferenceData?.entryPoints?.find(
        ep => ep.entryPointType === 'video'
    );

    return entryPointVideo?.uri || evento.data.hangoutLink || null;
}

// ==========================================
// PERSISTÊNCIA DO PIX EM JSON
// ==========================================
const pixFile = path.join(__dirname, 'config', 'pixConfig.json');
if (fs.existsSync(pixFile)) {
    try {
        pixConfig = JSON.parse(fs.readFileSync(pixFile, 'utf8'));
    } catch (e) {
        pixConfig = {};
    }
}

async function salvarPix() {
    fs.writeFileSync(pixFile, JSON.stringify(pixConfig, null, 2));
    if (typeof salvarPixNoGitHub === 'function') {
        await salvarPixNoGitHub(pixConfig);
    }
}

function formatarMoeda(valor) {
    return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

client.once('ready', () => {
    console.log(`Bot online como: ${client.user.tag}`);
});

// ==========================================
// FUNÇÃO DE RODÍZIO DE ADM AUTOMÁTICO
// ==========================================
async function puxarProximoMediador(guild, jogadoresPartida, tipoModo, valorAposta, canalOrigem) {
    if (filaMediadores.length === 0) {
        try {
            await canalOrigem.send({
                content: `⚠️ A fila de **${tipoModo.toUpperCase()} (${formatarMoeda(valorAposta)})** encheu, mas **não há nenhum mediador na fila de mediadores!** Entrem na fila usando \`!mediador\`.`
            });
        } catch (err) {}
        return;
    }

    const admId = filaMediadores.shift();
    filaMediadores.push(admId);

    try {
        const categoriaDestino = canalOrigem.parent || guild.channels.cache.find(c => c.type === ChannelType.GuildCategory);
        const numPartida = Math.floor(Math.random() * 900000 + 100000);

        const canalPrivado = await guild.channels.create({
            name: `sala-${tipoModo}`.toLowerCase().replace(/\s/g, '-'),
            type: ChannelType.GuildText,
            parent: categoriaDestino ? categoriaDestino.id : null,
            permissionOverwrites: [
                { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                ...jogadoresPartida.map(pId => ({
                    id: typeof pId === 'object' ? pId.id : pId,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
                })),
                { id: admId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
            ]
        });

        const taxaAdm = 0.05;
        const statusJogadores = jogadoresPartida.map(p => {
            const id = typeof p === 'object' ? p.id : p;
            return `🔴 <@${id}>`;
        }).join('\n');

        // Antes de confirmar -> imagem grande
        const embedConfirmacao = new EmbedBuilder()
            .setColor('#FF0000')
            .setImage(GIF_HELLFIRE_IMAGEM)
            .setTitle(`${EMOJI_COROA} HELLFIRE E-SPORTS | Confirmação #${numPartida}`)
            .addFields(
                { name: `${EMOJI_FORMATO} Modo:`, value: `${tipoModo.toUpperCase()}`, inline: false },
                { name: `${EMOJI_MOEDAS} Valor da Aposta:`, value: `${formatarMoeda(valorAposta)} (Taxa ADM: ${formatarMoeda(taxaAdm)})`, inline: false },
                { name: '🛡️ Mediador Designado:', value: `<@${admId}>`, inline: false },
                { name: `${EMOJI_COROA} Jogadores`, value: statusJogadores, inline: false }
            )
            .setFooter({ text: 'Ambos os jogadores devem confirmar para liberar o Pix e iniciar a partida.' });

        const botoesConfirmacao = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`btn_confirmar_${numPartida}`).setLabel('Confirmar').setStyle(ButtonStyle.Success).setEmoji('✅'),
            new ButtonBuilder().setCustomId(`btn_cancelar_${numPartida}`).setLabel('Cancelar').setStyle(ButtonStyle.Danger).setEmoji('✖️')
        );

        await canalPrivado.send({
            content: `${jogadoresPartida.map(p => typeof p === 'object' ? `<@${p.id}>` : `<@${p}>`).join(' ')} <@${admId}>`,
            embeds: [embedConfirmacao],
            components: [botoesConfirmacao]
        });
    } catch (e) {
        console.log('Erro ao criar canal privado automático:', e);
    }
}

// ==========================================
// PAINEL DE MEDIADORES
// ==========================================
async function atualizarPainelMediadoresPorMensagem(message) {
    let statusTexto = 'Nenhum mediador na fila no momento.';
    if (filaMediadores.length > 0) {
        statusTexto = filaMediadores.map((id, index) => `${index + 1}º - <@${id}>`).join('\n');
    }

    // Fila de mediadores -> imagem grande
    const embedAtualizado = new EmbedBuilder()
        .setColor('#FF0000')
        .setImage(GIF_HELLFIRE_IMAGEM)
        .setTitle('🔥 HELLFIRE E-SPORTS | FILA DE MEDIADORES')
        .setDescription('Clique em **Entrar na Fila** para assumir uma partida ou em **Sair da Fila** caso precise sair.')
        .addFields({ name: 'Status da Fila', value: statusTexto, inline: false })
        .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_entrar_fila').setLabel('Entrar na Fila').setStyle(ButtonStyle.Success).setEmoji('✅'),
        new ButtonBuilder().setCustomId('btn_sair_fila').setLabel('Sair da Fila').setStyle(ButtonStyle.Danger).setEmoji('❌'),
        new ButtonBuilder().setCustomId('btn_atualizar_fila').setLabel('Atualizar').setStyle(ButtonStyle.Secondary).setEmoji('🔄'),
        new ButtonBuilder().setCustomId('btn_reset_fila').setLabel('Reset').setStyle(ButtonStyle.Secondary).setEmoji('⚙️')
    );

    try {
        await message.edit({ embeds: [embedAtualizado], components: [row] });
    } catch (e) {
        console.log('Erro ao atualizar painel de mediadores:', e);
    }
}

function criarBotoesMisto(chaveFila) {
    const linha = new ActionRowBuilder();

    if (chaveFila === '2x2-misto') {
        linha.addComponents(new ButtonBuilder().setCustomId(`${chaveFila}_emu_1`).setLabel('1º Emu').setStyle(ButtonStyle.Secondary));
    } else if (chaveFila === '3x3-misto') {
        linha.addComponents(
            new ButtonBuilder().setCustomId(`${chaveFila}_emu_1`).setLabel('1º Emu').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`${chaveFila}_emu_2`).setLabel('2º Emu').setStyle(ButtonStyle.Secondary)
        );
    } else if (chaveFila === '4x4-misto') {
        linha.addComponents(
            new ButtonBuilder().setCustomId(`${chaveFila}_emu_1`).setLabel('1º Emu').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`${chaveFila}_emu_2`).setLabel('2º Emu').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`${chaveFila}_emu_3`).setLabel('3º Emu').setStyle(ButtonStyle.Secondary)
        );
    }

    linha.addComponents(new ButtonBuilder().setCustomId(`${chaveFila}_sair`).setLabel('Sair da fila').setStyle(ButtonStyle.Danger).setEmoji('✖️'));
    return linha;
}

async function atualizarPainelMisto(interaction, chaveFila) {
    try {
        const fila = filasMistas[chaveFila];
        const mensagem = interaction.message;
        const taxaAdm = 0.05;

        let listaTexto = 'Sem jogadores...';
        if (fila.emus && fila.emus.length > 0) {
            listaTexto = fila.emus.map((id, index) => `🔴 <@${id}> | ${index + 1}º Emu`).join('\n');
        }

        // Fila normal (misto) -> miniatura pequena no cantinho
        const embedAtualizada = new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} ${fila.formato} | HELLFIRE E-SPORTS`)
            .setThumbnail(GIF_HELLFIRE_THUMBNAIL)
            .addFields(
                { name: `${EMOJI_FORMATO} Formato`, value: fila.formato, inline: false },
                { name: `${EMOJI_MOEDAS} Preço`, value: `${formatarMoeda(fila.valor)} (Taxa ADM: ${formatarMoeda(taxaAdm)})`, inline: false },
                { name: `${EMOJI_COROA} Jogadores`, value: listaTexto, inline: false }
            )
            .setColor('#0099ff');

        const linhaBotoes = criarBotoesMisto(chaveFila);
        await mensagem.edit({ embeds: [embedAtualizada], components: [linhaBotoes] });
    } catch (err) {
        console.error('Erro ao atualizar painel misto:', err);
    }
}

// ==========================================
// COMANDOS DE MENSAGEM
// ==========================================
client.on('messageCreate', async (message) => {
    if (message.author.bot) return;

    if (typeof processarComandosSala === 'function') {
        const foiSala = await processarComandosSala(message, {
            confirmadosPartida,
            filaMediadores
        });
        if (foiSala) return;
    }

    if (typeof processarMensagemPagamentoPG === 'function') {
        const foiPg = await processarMensagemPagamentoPG(message, {
            confirmadosPartida,
            filaMediadores,
            pixConfig,
            formatarMoeda
        });
        if (foiPg) return;
    }

    const conteudoTrim = message.content.trim();
    if (conteudoTrim.toLowerCase() === '.tela' || conteudoTrim.toLowerCase().startsWith('.tela ')) {
        const ehMediadorOuAdmin = message.member && (
            message.member.permissions.has(PermissionFlagsBits.Administrator) ||
            message.member.permissions.has(PermissionFlagsBits.ManageGuild) ||
            filaMediadores.includes(message.author.id)
        );
        if (!ehMediadorOuAdmin) {
            await message.reply({ content: '❌ Apenas mediadores ou administradores podem usar `.tela`.' }).catch(() => {});
            return;
        }

        const argumentoTitulo = conteudoTrim.slice(5).trim() || `Tela • ${message.channel.name || 'Partida'}`;

        try {
            const meetLink = await criarLinkGoogleMeet(argumentoTitulo);
            if (!meetLink) {
                await message.reply({ content: '❌ Não foi possível gerar o link do Google Meet.' }).catch(() => {});
                return;
            }

            const embedTela = new EmbedBuilder()
                .setColor('#FF0000')
                .setTitle('🖥️ TELA / GOOGLE MEET | HELLFIRE E-SPORTS')
                .setDescription(
                    `• **Solicitado por:** <@${message.author.id}>\n` +
                    `• **Assunto:** ${argumentoTitulo}\n` +
                    `• **Link do Meet:** ${meetLink}`
                )
                .setFooter({ text: 'HELLFIRE E-SPORTS • Compartilhamento de Tela' });

            await message.reply({ embeds: [embedTela] }).catch(() => {});
        } catch (err) {
            console.error('Erro ao gerar link do Google Meet no .tela:', err);
            await message.reply({
                content: '❌ Erro ao gerar link do Meet. Verifica a variável `GOOGLE_SERVICE_ACCOUNT_JSON` no Render e se o calendário está compartilhado com a conta de serviço.'
            }).catch(() => {});
        }
        return;
    }

    if (conteudoTrim.toLowerCase() === '.p' || conteudoTrim.toLowerCase().startsWith('.p ')) {
        const usuarioMencionado = message.mentions.users.first() || message.author;
        const perfil = obterPerfilJogador(global.statsJogadores, usuarioMencionado.id);
        const embedPerfil = montarEmbedPerfil(usuarioMencionado, perfil);

        await message.channel.send({ embeds: [embedPerfil] }).catch(() => {});
        return;
    }

    if (conteudoTrim.toLowerCase() === '.aux') {
        const ehAdm = message.member && (
            message.member.permissions.has(PermissionFlagsBits.Administrator) ||
            message.member.permissions.has(PermissionFlagsBits.ManageGuild) ||
            filaMediadores.includes(message.author.id)
        );
        if (!ehAdm) return;

        await message.delete().catch(() => {});
        if (typeof enviarPainelAcoesMediador === 'function') {
            await enviarPainelAcoesMediador(message.channel, message.author.id).catch(() => {});
        }
        return;
    }

    if (message.content.startsWith('!limpar')) {
        try {
            await message.delete().catch(() => {});
            const fetched = await message.channel.messages.fetch({ limit: 50 });
            for (const msg of fetched.values()) {
                await msg.delete().catch(() => {});
            }
        } catch (e) {
            console.log('Erro ao limpar mensagens:', e);
        }
        return;
    }

    if (message.content.startsWith('!ticket')) {
        await message.delete().catch(() => {});

        const embedTicket = new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} HELLFIRE E-SPORTS | Central de Atendimento 🎫`)
            .setImage(GIF_HELLFIRE_IMAGEM)
            .setDescription('📂 Seja bem-vindo(a) ao sistema de atendimento! Aqui você pode abrir um ticket de forma rápida e organizada.\n\n👇 **Selecione uma das opções no menu abaixo para iniciar seu atendimento e aguarde que nossa equipe irá te responder o mais breve possível.**')
            .setColor('#0099ff');

        const menuRow = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
                .setCustomId('criar_ticket')
                .setPlaceholder('Selecione o ticket que deseja abrir')
                .addOptions(
                    new StringSelectMenuOptionBuilder().setLabel('Suporte').setDescription('Auxílio, ajudas, dúvidas e propostas...').setValue('suporte').setEmoji('💬'),
                    new StringSelectMenuOptionBuilder().setLabel('Reembolso').setDescription('Adm pagou errado, sumiu e precisa de reembolso.').setValue('reembolso').setEmoji('💳'),
                    new StringSelectMenuOptionBuilder().setLabel('Seja Mediador').setDescription('Abra ticket aqui para fazer parte da equipe.').setValue('seja_mediador').setEmoji('🛡️'),
                    new StringSelectMenuOptionBuilder().setLabel('Divulgação').setDescription('Caso queira uma divulgação.').setValue('divulgacao').setEmoji('📢')
                )
        );

        await message.channel.send({ embeds: [embedTicket], components: [menuRow] });
        return;
    }

    if (message.content.startsWith('!postar')) {
        const args = message.content.trim().split(/\s+/);
        if (args.length < 3) {
            return message.reply('Use o formato correto com espaço: `!postar 1x1 100.00`');
        }

        const tipoModo = args[1];
        const valor = parseFloat(args[2].replace(',', '.'));

        if (isNaN(valor)) {
            return message.reply('❌ Por favor, insira um valor numérico válido, ex: `!postar 1x1 100.00`');
        }

        await message.delete().catch(() => {});
        const taxaAdm = 0.05;

        let nomeFormato = `${tipoModo.toUpperCase()} Mobile`;
        const channelName = message.channel.name.toLowerCase();
        if (channelName.includes('emu')) {
            nomeFormato = `${tipoModo.toUpperCase()} Emulador`;
        } else if (channelName.includes('misto')) {
            nomeFormato = `${tipoModo.toUpperCase()} Misto`;
        }

        // Fila normal -> miniatura pequena no cantinho
        const embed = new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} ${nomeFormato} | HELLFIRE E-SPORTS`)
            .setThumbnail(GIF_HELLFIRE_THUMBNAIL)
            .addFields(
                { name: `${EMOJI_FORMATO} Formato`, value: nomeFormato, inline: false },
                { name: `${EMOJI_MOEDAS} Preço`, value: `${formatarMoeda(valor)} (Taxa ADM: ${formatarMoeda(taxaAdm)})`, inline: false },
                { name: `${EMOJI_COROA} Jogadores`, value: 'Sem jogadores...', inline: false }
            )
            .setColor('#0099ff');

        const botoes = new ActionRowBuilder();

        if (tipoModo.toLowerCase().includes('1x1')) {
            botoes.addComponents(
                new ButtonBuilder().setCustomId(`entrar|${tipoModo}|${valor}|Gelo Normal`).setLabel('Gelo Normal').setStyle(ButtonStyle.Success).setEmoji('🧊'),
                new ButtonBuilder().setCustomId(`entrar|${tipoModo}|${valor}|Gelo Infinito`).setLabel('Gelo Infinito').setStyle(ButtonStyle.Secondary).setEmoji('🧊'),
                new ButtonBuilder().setCustomId(`sair|${tipoModo}|${valor}|Sair`).setLabel('Sair').setStyle(ButtonStyle.Danger).setEmoji('✖️')
            );
        } else {
            botoes.addComponents(
                new ButtonBuilder().setCustomId(`entrar|${tipoModo}|${valor}|Normal`).setLabel('NORMAL').setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId(`entrar|${tipoModo}|${valor}|Full Ump Xm8`).setLabel('FULL UMP XM8').setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId(`sair|${tipoModo}|${valor}|Sair`).setLabel('Sair').setStyle(ButtonStyle.Danger).setEmoji('✖️')
            );
        }

        await message.channel.send({ embeds: [embed], components: [botoes] });
        return;
    }

    if (message.content.startsWith('!painel')) {
        const argumentos = message.content.split(' ');
        const tipo = argumentos[1];
        const valorArg = parseFloat((argumentos[2] || '5.00').replace(',', '.'));

        if (!filasMistas[tipo]) {
            return message.reply('❌ Tipo inválido. Use: `!painel 2x2-misto 5.00`, `!painel 3x3-misto 5.00` ou `!painel 4x4-misto 5.00`.');
        }

        const configuracao = filasMistas[tipo];
        configuracao.valor = isNaN(valorArg) ? 5.00 : valorArg;
        const taxaAdm = 0.05;

        // Fila normal (misto) -> miniatura pequena no cantinho
        const embedPainel = new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} ${configuracao.formato} | HELLFIRE E-SPORTS`)
            .setThumbnail(GIF_HELLFIRE_THUMBNAIL)
            .addFields(
                { name: `${EMOJI_FORMATO} Formato`, value: configuracao.formato, inline: false },
                { name: `${EMOJI_MOEDAS} Preço`, value: `${formatarMoeda(configuracao.valor)} (Taxa ADM: ${formatarMoeda(taxaAdm)})`, inline: false },
                { name: `${EMOJI_COROA} Jogadores`, value: 'Sem jogadores...', inline: false }
            )
            .setColor('#0099ff');

        const linhaBotoes = criarBotoesMisto(tipo);

        await message.channel.send({ embeds: [embedPainel], components: [linhaBotoes] });
        await message.delete().catch(() => {});
        return;
    }

    if (message.content.toLowerCase() === '!mediador') {
        // Fila de mediadores -> imagem grande
        const embed = new EmbedBuilder()
            .setTitle('🔥 HELLFIRE E-SPORTS | FILA DE MEDIADORES')
            .setImage(GIF_HELLFIRE_IMAGEM)
            .setDescription('Clique em **Entrar na Fila** para assumir uma partida ou em **Sair da Fila** caso precise sair.')
            .addFields({ name: 'Status da Fila', value: 'Nenhum mediador na fila no momento.', inline: false })
            .setColor('#FF0000');

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('btn_entrar_fila').setLabel('Entrar na Fila').setStyle(ButtonStyle.Success).setEmoji('✅'),
            new ButtonBuilder().setCustomId('btn_sair_fila').setLabel('Sair da Fila').setStyle(ButtonStyle.Danger).setEmoji('❌'),
            new ButtonBuilder().setCustomId('btn_atualizar_fila').setLabel('Atualizar').setStyle(ButtonStyle.Secondary).setEmoji('🔄'),
            new ButtonBuilder().setCustomId('btn_reset_fila').setLabel('Reset').setStyle(ButtonStyle.Secondary).setEmoji('⚙️')
        );

        await message.channel.send({ embeds: [embed], components: [row] });
        await message.delete().catch(() => {});
        return;
    }

    if (message.content.toLowerCase() === '!pix') {
        const embed = new EmbedBuilder()
            .setTitle('⚡ Configuração de Pix & Mediação')
            .setImage(GIF_HELLFIRE_IMAGEM)
            .setDescription('Clique no botão abaixo para configurar sua **Chave Pix**, **Nome do Titular** e **Mensagem de Pré-Pagamento**.')
            .setColor('#FF0000');

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('btn_config_pix').setLabel('Configurar Pix').setStyle(ButtonStyle.Primary).setEmoji('💳'),
            new ButtonBuilder().setCustomId('btn_ver_qrcode').setLabel('Ver QR-Code').setStyle(ButtonStyle.Secondary).setEmoji('📷'),
            new ButtonBuilder().setCustomId('btn_testar_pix').setLabel('Testar Pix').setStyle(ButtonStyle.Success).setEmoji('🧪')
        );

        await message.channel.send({ embeds: [embed], components: [row] });
        await message.delete().catch(() => {});
        return;
    }
});

// ==========================================
// INTERAÇÕES (TICKETS, MODAIS E BOTÕES)
// ==========================================
client.on('interactionCreate', async (interaction) => {
    if (interaction.isStringSelectMenu() && interaction.customId === 'criar_ticket') {
        if (!interaction.deferred && !interaction.replied) {
            await interaction.deferReply({ ephemeral: true }).catch(() => {});
        }

        const guild = interaction.guild;
        const user = interaction.user;
        const opcaoEscolhida = interaction.values[0];

        try {
            const categoriaDestino = interaction.channel.parent || guild.channels.cache.find(c => c.type === ChannelType.GuildCategory);

            const canalPrivado = await guild.channels.create({
                name: `ticket-${user.username}`.toLowerCase().replace(/[^a-z0-9]/g, '-'),
                type: ChannelType.GuildText,
                parent: categoriaDestino ? categoriaDestino.id : null,
                permissionOverwrites: [
                    {
                        id: guild.id,
                        deny: [PermissionFlagsBits.ViewChannel],
                    },
                    {
                        id: user.id,
                        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
                    },
                    {
                        id: client.user.id,
                        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels],
                    },
                ],
            });

            const embedTicketAberto = new EmbedBuilder()
                .setTitle(`${EMOJI_COROA} Atendimento | ${opcaoEscolhida.toUpperCase()}`)
                .setImage(GIF_HELLFIRE_IMAGEM)
                .setDescription(`Olá <@${user.id}>, seu canal de atendimento foi aberto com sucesso!\nA equipe de suporte e a administração já foram notificadas.\n\nClique no botão abaixo quando quiser encerrar e fechar este atendimento.`)
                .setColor('#0099ff');

            const botaoFecharTicket = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('fechar_ticket').setLabel('Fechar Ticket').setStyle(ButtonStyle.Danger).setEmoji('🔒')
            );

            await canalPrivado.send({
                content: `<@${user.id}>`,
                embeds: [embedTicketAberto],
                components: [botaoFecharTicket]
            });

            await interaction.editReply({ content: `✅ Seu ticket foi criado com sucesso em ${canalPrivado}!` });
        } catch (error) {
            console.error('Erro ao criar ticket:', error);
            await interaction.editReply({ content: '❌ Ocorreu um erro ao criar o canal do ticket.' });
        }
        return;
    }

    if (interaction.isButton() && interaction.customId === 'btn_ver_qrcode') {
        const config = pixConfig[interaction.user.id] || Object.values(pixConfig)[0];
        if (!config || !config.chave) {
            return interaction.reply({ content: '❌ Nenhuma chave Pix configurada ainda! Use **Configurar Pix** primeiro.', ephemeral: true }).catch(() => {});
        }
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent('HELLFIRE-ESPORTS-PIX-EXEMPLO')}&color=000000&bgcolor=ffffff&margin=2&ecc=M`;
        const embedQrTeste = new EmbedBuilder()
            .setColor('#ffffff')
            .setTitle('📷 Prévia do QR Code Padrão')
            .setDescription(`**Chave:** \`${config.chave}\`\n**Titular:** ${config.nome}`)
            .setImage(qrUrl);

        return interaction.reply({ embeds: [embedQrTeste], ephemeral: true }).catch(() => {});
    }

    await handleButtonInteraction(interaction, {
        client,
        confirmadosPartida,
        filaMediadores,
        pixConfig,
        salvarPix,
        formatarMoeda,
        puxarProximoMediador,
        atualizarPainelMediadoresPorMensagem,
        atualizarPainelMisto,
        limitesFila,
        filasMistas
    });
});

client.login(process.env.DISCORD_TOKEN);
