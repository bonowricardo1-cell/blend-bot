const {
    EmbedBuilder,
    ChannelType,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const fs = require('fs');
const path = require('path');

// Link direto (URL) do GIF/card da HELLFIRE E-SPORTS (formato wide para exibição grande no embed)
const GIF_HELLFIRE_IMAGEM = 'https://i.postimg.cc/d0DmLgzb/video-editado-5s-60fps-wide-ezgif-com-video-to-gif-converter.gif';
const GIF_HELLFIRE_THUMBNAIL = GIF_HELLFIRE_IMAGEM;
const GIF_SAMURAI_THUMBNAIL = GIF_HELLFIRE_IMAGEM;

const EMOJI_COROA = '<a:jogadores:1545612976877346826>';
const EMOJI_FORMATO = '<a:formato:1545612907763728424>';
const EMOJI_MOEDAS = '<a:moedas:1545612654746411048>';
const COR_HELLFIRE_VERMELHO = '#FF0000';

const statsFile = path.join(__dirname, '..', 'config', 'statsJogadores.json');
const estadoPixCanais = new Map();

function criarBotoesFilaMista(chaveFila) {
    const linha = new ActionRowBuilder();
    const chaveLimpa = String(chaveFila || '').toLowerCase();

    if (chaveLimpa.includes('2x2')) {
        linha.addComponents(
            new ButtonBuilder().setCustomId(`${chaveLimpa}_emu_1`).setLabel('1º Emu').setStyle(ButtonStyle.Secondary)
        );
    } else if (chaveLimpa.includes('3x3')) {
        linha.addComponents(
            new ButtonBuilder().setCustomId(`${chaveLimpa}_emu_1`).setLabel('1º Emu').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`${chaveLimpa}_emu_2`).setLabel('2º Emu').setStyle(ButtonStyle.Secondary)
        );
    } else if (chaveLimpa.includes('4x4')) {
        linha.addComponents(
            new ButtonBuilder().setCustomId(`${chaveLimpa}_emu_1`).setLabel('1º Emu').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`${chaveLimpa}_emu_2`).setLabel('2º Emu').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`${chaveLimpa}_emu_3`).setLabel('3º Emu').setStyle(ButtonStyle.Secondary)
        );
    } else {
        linha.addComponents(
            new ButtonBuilder().setCustomId(`${chaveLimpa}_emu_1`).setLabel('1º Emu').setStyle(ButtonStyle.Secondary)
        );
    }

    linha.addComponents(
        new ButtonBuilder().setCustomId(`${chaveLimpa}_sair`).setLabel('Sair da fila').setStyle(ButtonStyle.Danger).setEmoji('✖️')
    );

    return linha;
}

function carregarStats() {
    if (fs.existsSync(statsFile)) {
        try {
            return JSON.parse(fs.readFileSync(statsFile, 'utf8'));
        } catch (e) {
            return {};
        }
    }
    return {};
}

function salvarStats(statsObj) {
    try {
        fs.mkdirSync(path.dirname(statsFile), { recursive: true });
        fs.writeFileSync(statsFile, JSON.stringify(statsObj, null, 2));
    } catch (e) {
        console.error('Erro ao salvar statsJogadores.json:', e);
    }
}

function obterPerfilJogador(statsObj, userId) {
    if (!statsObj[userId]) {
        statsObj[userId] = {
            vitorias: 0,
            derrotas: 0,
            consecutivas: 0,
            coins: 0
        };
    }
    return statsObj[userId];
}

function calcularWinrate(perfil) {
    const total = (perfil.vitorias || 0) + (perfil.derrotas || 0);
    if (total <= 0) return '0%';
    const taxa = ((perfil.vitorias || 0) / total) * 100;
    const formatada = Number.isInteger(taxa) ? String(taxa) : taxa.toFixed(2).replace('.', ',');
    return `${formatada}%`;
}

function montarEmbedPerfil(targetUser, perfil) {
    const totalPartidas = (perfil.vitorias || 0) + (perfil.derrotas || 0);
    const winrateTexto = calcularWinrate(perfil);
    const nomeExibicao = targetUser.globalName || targetUser.username;

    return new EmbedBuilder()
        .setColor(COR_HELLFIRE_VERMELHO)
        .setThumbnail(targetUser.displayAvatarURL({ extension: 'png', size: 256 }))
        .setTitle(`Perfil de ${nomeExibicao}`)
        .addFields(
            {
                name: '📊 Estatísticas',
                value:
                    `Vitórias: **${perfil.vitorias || 0}** • Derrotas: **${perfil.derrotas || 0}**\n` +
                    `Consecutivas: **${perfil.consecutivas || 0}** • Total de Partidas: **${totalPartidas}**\n` +
                    `Winrate: **${winrateTexto}**`,
                inline: false
            },
            {
                name: `${EMOJI_MOEDAS} Coins`,
                value: `**${perfil.coins || 0}**`,
                inline: false
            }
        )
        .setFooter({ text: 'HELLFIRE E-SPORTS • Histórico de Apostas' });
}

function normalizarNomePix(texto) {
    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function gerarUrlQrCodePadrao() {
    const dadoQr = encodeURIComponent('HELLFIRE-ESPORTS-PIX-EXEMPLO');
    return `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${dadoQr}&color=000000&bgcolor=ffffff&margin=2&ecc=M`;
}

function criarMenuAuxiliarPartida() {
    return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId('menu_aux_partida')
            .setPlaceholder('No fim da partida, use .aux ou selecione aqui')
            .addOptions(
                new StringSelectMenuOptionBuilder()
                    .setLabel('Finalizar Aposta')
                    .setDescription('Encerrar a aposta e fechar o canal')
                    .setValue('finalizar_aposta')
                    .setEmoji('🗑️'),
                new StringSelectMenuOptionBuilder()
                    .setLabel('Menu da Aposta')
                    .setDescription('Definir Vencedor (+1 Coin) ou W.O')
                    .setValue('menu_da_aposta')
                    .setEmoji('🎮'),
                new StringSelectMenuOptionBuilder()
                    .setLabel('Revancha')
                    .setDescription('Limpar mensagens no mesmo canal para liberar Pix novamente')
                    .setValue('revancha')
                    .setEmoji('🔁')
            )
    );
}

async function enviarPainelAcoesMediador(canal, userId) {
    const rowMediador = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_menu_da_aposta').setLabel('Menu da Aposta').setStyle(ButtonStyle.Primary).setEmoji('🎮'),
        new ButtonBuilder().setCustomId('btn_revancha').setLabel('Revancha').setStyle(ButtonStyle.Secondary).setEmoji('🔁'),
        new ButtonBuilder().setCustomId('btn_finalizar_aposta').setLabel('Finalizar Aposta').setStyle(ButtonStyle.Danger).setEmoji('🗑️')
    );

    const embedPainel = new EmbedBuilder()
        .setColor(COR_HELLFIRE_VERMELHO)
        .setTitle('🔥 HELLFIRE E-SPORTS | PAINEL DO MEDIADOR')
        .setDescription(
            `🛡️ **Mediador:** <@${userId}>\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `🎮 **Menu da Aposta:** Definir Vencedor (+1 Coin) ou W.O\n` +
            `🔁 **Revancha:** Limpa a sala no mesmo canal para liberar Pix\n` +
            `🗑️ **Finalizar Aposta:** Encerra a aposta e fecha o canal`
        )
        .setFooter({ text: 'HELLFIRE E-SPORTS • Digite .aux no chat sempre que precisar' });

    await canal.send({
        content: `<@${userId}>`,
        embeds: [embedPainel],
        components: [rowMediador]
    });
}

async function processarComandosSala(message, deps = {}) {
    const {
        filaMediadores = [],
        confirmadosPartida = new Map(),
        onComandoSala = null
    } = deps;

    if (!message || message.author.bot || !message.guild || !message.channel) return false;

    const match = message.content.trim().match(/^\.?(cs2|cs|go)\b/i);
    if (!match) return false;

    const comando = match[1].toLowerCase();
    const member = message.member;

    const ehMediadorOuAdmin = Boolean(
        member && (
            member.permissions.has(PermissionFlagsBits.Administrator) ||
            member.permissions.has(PermissionFlagsBits.ManageGuild) ||
            (Array.isArray(filaMediadores) && filaMediadores.includes(message.author.id))
        )
    );

    if (!ehMediadorOuAdmin) {
        await message.reply({
            content: `❌ Apenas mediadores ou administradores podem usar \`${comando}\` / \`.${comando}\`.`
        }).catch(() => {});
        return true;
    }

    const dadosCanal = confirmadosPartida.get(message.channel.id) || {};
    confirmadosPartida.set(message.channel.id, {
        ...dadosCanal,
        ultimoComandoSala: comando,
        atualizadoEm: Date.now()
    });

    if (typeof onComandoSala === 'function') {
        await onComandoSala({ comando, message, dadosCanal });
    }

    const descModo = comando === 'cs'
        ? 'Configuração CS (Limite SIM) + iniciar sala'
        : comando === 'cs2'
            ? 'Configuração CS2 (Limite NÃO) + iniciar sala'
            : 'Iniciar sala direto (DECOLAR)';

    const embedComando = new EmbedBuilder()
        .setColor(COR_HELLFIRE_VERMELHO)
        .setTitle(`🎮 COMANDO DE SALA: ${comando.toUpperCase()}`)
        .setDescription(
            `• **Solicitado por:** <@${message.author.id}>\n` +
            `• **Ação:** ${descModo}\n` +
            `• **Controle:** \`${comando}\``
        )
        .setFooter({ text: 'HELLFIRE E-SPORTS • Controle de Sala' });

    await message.reply({ embeds: [embedComando] }).catch(() => {});
    return true;
}

async function processarMensagemPagamentoPG(message, deps = {}) {
    const {
        confirmadosPartida = new Map(),
        filaMediadores = [],
        pixConfig = {},
        formatarMoeda = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    } = deps;

    if (!message || message.author.bot || !message.guild || !message.channel) return false;

    const conteudo = message.content.trim();
    if (!/^pg\b/i.test(conteudo)) return false;

    const nomeDigitadoRaw = conteudo.replace(/^pg\s*/i, '').trim();
    const dadosCanal = confirmadosPartida.get(message.channel.id) || {};

    let mediadorId = dadosCanal.mediadorDesignado || null;
    if (!mediadorId && message.channel.messages) {
        const recentes = await message.channel.messages.fetch({ limit: 15 }).catch(() => null);
        if (recentes) {
            const msgComMed = recentes.find(m => m.content && m.content.includes('<@'));
            if (msgComMed) {
                const match = msgComMed.content.match(/<@!?(\d+)>/);
                if (match) mediadorId = match[1];
            }
        }
    }
    if (!mediadorId && Array.isArray(filaMediadores) && filaMediadores.length > 0) {
        mediadorId = filaMediadores[0];
    }

    const configPix = (mediadorId && pixConfig[mediadorId]) || Object.values(pixConfig)[0] || {};
    const nomeRecebedorRaw = (configPix.nome && configPix.nome.trim()) ? configPix.nome.trim() : 'HELLFIRE E-SPORTS';

    const nomeDigitadoNorm = normalizarNomePix(nomeDigitadoRaw);
    const canalEstado = estadoPixCanais.get(message.channel.id) || { jogadores: {} };
    const registroAnterior = canalEstado.jogadores[message.author.id];

    if (registroAnterior && registroAnterior.status === 'confirmado') {
        await message.reply({
            content: `✅ <@${message.author.id}>, seu Pix já foi **confirmado** pelo mediador nesta partida.`
        }).catch(() => {});
        return true;
    }

    if (!nomeDigitadoNorm) {
        canalEstado.jogadores[message.author.id] = {
            status: 'incompleto',
            nomeInformado: '(vazio)',
            atualizadoEm: Date.now()
        };
        estadoPixCanais.set(message.channel.id, canalEstado);

        const embedIncompleto = new EmbedBuilder()
            .setColor(COR_HELLFIRE_VERMELHO)
            .setTitle('❌ FORMATO INCOMPLETO | INFORME O NOME')
            .setDescription(
                `Jogador: <@${message.author.id}>\n` +
                `Enviado: \`${conteudo}\`\n` +
                `Use o formato: **PG NOME** (ex.: \`PG DIOGO SILVA\` ou \`PG ${nomeRecebedorRaw.toUpperCase()}\`)`
            )
            .setFooter({ text: 'HELLFIRE E-SPORTS • Conferência de Pix' });

        await message.reply({
            content: mediadorId ? `<@${mediadorId}>` : null,
            embeds: [embedIncompleto]
        }).catch(() => {});
        return true;
    }

    canalEstado.jogadores[message.author.id] = {
        status: 'aguardando_confirmacao',
        nomeInformado: nomeDigitadoRaw,
        recebedorPix: nomeRecebedorRaw,
        atualizadoEm: Date.now()
    };
    estadoPixCanais.set(message.channel.id, canalEstado);

    const valorBase = dadosCanal.valorAposta ? parseFloat(dadosCanal.valorAposta) : null;
    const valorTotalTexto = (!isNaN(valorBase) && valorBase > 0)
        ? `\nValor da partida (+ R$ 0,05 taxa): **${formatarMoeda(Number((valorBase + 0.05).toFixed(2)))}**`
        : '';

    const embedAguardando = new EmbedBuilder()
        .setColor(COR_HELLFIRE_VERMELHO)
        .setTitle('⏳ AGUARDANDO CONFIRMAÇÃO DO PIX')
        .setDescription(
            `Pagador (Discord): <@${message.author.id}>\n` +
            `Informado: **PG ${nomeDigitadoRaw.toUpperCase()}**\n` +
            `Recebedor (Pix): **${nomeRecebedorRaw.toUpperCase()}**${valorTotalTexto}\n` +
            `Status: **Aguardando confirmação do mediador no extrato**`
        )
        .setFooter({ text: 'Apenas o mediador ou ADM deve clicar em Confirmar Pix após conferir o banco.' });

    const rowConfirmar = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`btn_confirmar_pix_pg|${message.author.id}`)
            .setLabel('Confirmar Pix')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅')
    );

    await message.reply({
        content: mediadorId ? `<@${mediadorId}>` : null,
        embeds: [embedAguardando],
        components: [rowConfirmar]
    }).catch(() => {});

    return true;
}

async function handleButtonInteraction(interaction, deps = {}) {
    const {
        client = interaction.client,
        confirmadosPartida = new Map(),
        filaMediadores = [],
        pixConfig = {},
        salvarPix = async () => {},
        formatarMoeda = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        puxarProximoMediador,
        atualizarPainelMediadoresPorMensagem,
        atualizarPainelMisto,
        limitesFila = {},
        filasMistas = {}
    } = deps;

    const { customId, user, message, guild, member } = interaction;
    if (!customId) return;

    if (!global.statsJogadores) {
        global.statsJogadores = carregarStats();
    }

    const taxaAdmFixa = 0.05;

    function detectarFormatoCanal(tipoModo, canal) {
        const modoLimpo = String(tipoModo || '').toUpperCase();
        const nomeCanal = (canal && canal.name ? canal.name : '').toLowerCase();

        if (nomeCanal.includes('emu') || modoLimpo.includes('EMU')) {
            return { tipoPartida: 'Emu', selecaoTexto: '1 Emu', labelFormato: `${modoLimpo.replace(/-EMU/i, '')} Emulador` };
        }
        if (nomeCanal.includes('misto') || modoLimpo.includes('MISTO')) {
            return { tipoPartida: 'Misto', selecaoTexto: 'Misto', labelFormato: `${modoLimpo.replace(/-MISTO/i, '')} Misto` };
        }
        return { tipoPartida: 'Mobile', selecaoTexto: 'Mobile', labelFormato: `${modoLimpo} Mobile` };
    }

    // Fila normal (1x1, 2x2, 3x3, 4x4, emu, misto) -> miniatura pequena no cantinho
    function montarEmbedFilaPadrao(tituloModo, formatoTexto, valorBase, listaJogadoresTexto = 'Sem jogadores...') {
        const tituloFinal = formatoTexto || `${String(tituloModo).toUpperCase()}`;
        return new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} ${tituloFinal} | HELLFIRE E-SPORTS`)
            .setThumbnail(GIF_HELLFIRE_THUMBNAIL)
            .addFields(
                { name: `${EMOJI_FORMATO} Formato`, value: tituloFinal, inline: false },
                { name: `${EMOJI_MOEDAS} Preço`, value: `${formatarMoeda(valorBase)} (Taxa ADM: ${formatarMoeda(taxaAdmFixa)})`, inline: false },
                { name: `${EMOJI_COROA} Jogadores`, value: listaJogadoresTexto, inline: false }
            )
            .setColor('#0099ff');
    }

    function verificarSeEhDonoOuVice() {
        if (!member || !guild) return false;
        if (guild.ownerId === user.id) return true;
        const cargosPermitidos = ['dono de tudo', 'vice dono', 'dono', 'vice-dono'];
        return member.roles.cache.some(role =>
            cargosPermitidos.some(nome => role.name.toLowerCase().includes(nome))
        );
    }

    async function verificarPermissaoMediadorOuAdmin() {
        if (!member) return false;
        if (member.permissions.has(PermissionFlagsBits.Administrator) || member.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return true;
        }
        if (message && message.embeds && message.embeds[0]) {
            const embed = message.embeds[0];
            const campoMediador = embed.fields.find(f => f.name.toLowerCase().includes('mediador'));
            if (campoMediador) {
                const match = campoMediador.value.match(/<@!?(\d+)>/);
                if (match && match[1] === user.id) return true;
            }
        }
        if (message && message.content) {
            const matchContent = message.content.match(/<@!?(\d+)>/);
            if (matchContent && matchContent[1] === user.id) return true;
        }
        if (Array.isArray(filaMediadores) && filaMediadores.includes(user.id)) return true;
        return false;
    }

    async function verificarSeEhParticipante() {
        if (message && message.embeds && message.embeds[0]) {
            const embed = message.embeds[0];
            const campoJogadores = embed.fields.find(f => f.name.toLowerCase().includes('jogadores'));
            if (campoJogadores && campoJogadores.value.includes(user.id)) return true;
        }
        return false;
    }

    function obterConfigPixMediador(mediadorId) {
        if (mediadorId && pixConfig[mediadorId]) return pixConfig[mediadorId];
        const primeiraConfig = Object.values(pixConfig)[0];
        return primeiraConfig || { chave: 'Não configurada', nome: 'HELLFIRE E-SPORTS', mensagem: '' };
    }

    async function obterJogadoresDaPartida() {
        const dadosCanal = confirmadosPartida.get(interaction.channelId);
        if (dadosCanal && Array.isArray(dadosCanal.jogadoresIds) && dadosCanal.jogadoresIds.length > 0) {
            return dadosCanal.jogadoresIds;
        }

        if (interaction.channel) {
            const msgs = await interaction.channel.messages.fetch({ limit: 20 }).catch(() => null);
            if (msgs) {
                const msgComJogadores = msgs.find(m =>
                    m.embeds &&
                    m.embeds[0] &&
                    m.embeds[0].fields.some(f => f.name.toLowerCase().includes('jogadores'))
                );
                if (msgComJogadores) {
                    const campoJog = msgComJogadores.embeds[0].fields.find(f => f.name.toLowerCase().includes('jogadores'));
                    if (campoJog) {
                        const ids = [...campoJog.value.matchAll(/<@!?(\d+)>/g)].map(m => m[1]);
                        if (ids.length > 0) return [...new Set(ids)];
                    }
                }
            }
        }
        return [];
    }

    async function obterMediadorDaPartida() {
        if (message && message.embeds && message.embeds[0]) {
            const campoMed = message.embeds[0].fields.find(f => f.name.toLowerCase().includes('mediador'));
            if (campoMed) {
                const match = campoMed.value.match(/<@!?(\d+)>/);
                if (match) return match[1];
            }
        }
        if (message && message.content) {
            const matchContent = message.content.match(/<@!?(\d+)>/);
            if (matchContent) return matchContent[1];
        }
        if (Array.isArray(filaMediadores) && filaMediadores.length > 0) {
            return filaMediadores[0];
        }
        return user.id;
    }

    async function obterValorBasePartida(canalAlvo = interaction.channel) {
        let valorApostaBase = 0.20;
        if (message && message.embeds && message.embeds[0]) {
            const campoValor = message.embeds[0].fields.find(f => f.name.toLowerCase().includes('preço') || f.name.toLowerCase().includes('valor'));
            if (campoValor) {
                const match = campoValor.value.match(/R\$\s*([\d,.]+)/);
                if (match) return parseFloat(match[1].replace(/\./g, '').replace(',', '.'));
            }
        }
        if (canalAlvo) {
            const msgs = await canalAlvo.messages.fetch({ limit: 15 }).catch(() => null);
            if (msgs) {
                const msgComPreco = msgs.find(m =>
                    m.embeds &&
                    m.embeds[0] &&
                    m.embeds[0].fields.some(f => f.name.toLowerCase().includes('preço') || f.name.toLowerCase().includes('valor'))
                );
                if (msgComPreco) {
                    const campoValor = msgComPreco.embeds[0].fields.find(f => f.name.toLowerCase().includes('preço') || f.name.toLowerCase().includes('valor'));
                    if (campoValor) {
                        const match = campoValor.value.match(/R\$\s*([\d,.]+)/);
                        if (match) return parseFloat(match[1].replace(/\./g, '').replace(',', '.'));
                    }
                }
            }
        }
        return valorApostaBase;
    }

    async function responderOpcoesMenuAposta(isReply = false) {
        const rowEscolhaModo = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('btn_modo_vencedor')
                .setLabel('Definir Vencedor')
                .setStyle(ButtonStyle.Success)
                .setEmoji('👑'),
            new ButtonBuilder()
                .setCustomId('btn_modo_wo')
                .setLabel('W.O')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('⚡')
        );

        const embedMenu = new EmbedBuilder()
            .setColor(COR_HELLFIRE_VERMELHO)
            .setTitle('🎮 MENU DA APOSTA | HELLFIRE E-SPORTS')
            .setDescription(
                '• **Definir Vencedor:** Atualiza o histórico (+1 vitória, +1 consecutiva e **+1 Coin**) e dá +1 derrota ao adversário.\n' +
                '• **W.O:** Registra vitória por W.O sem adicionar coin.'
            );

        const payload = {
            embeds: [embedMenu],
            components: [rowEscolhaModo],
            ephemeral: true
        };

        return isReply ? interaction.reply(payload).catch(() => {}) : interaction.followUp(payload).catch(() => {});
    }

    async function responderSelecaoJogadores(motivoTipo = 'vencedor', isReply = false) {
        const jogadoresIds = await obterJogadoresDaPartida();
        if (jogadoresIds.length === 0) {
            const errPayload = {
                content: '⚠️ Não encontrei os jogadores desta partida.',
                ephemeral: true
            };
            return isReply ? interaction.reply(errPayload).catch(() => {}) : interaction.followUp(errPayload).catch(() => {});
        }

        const prefixo = motivoTipo === 'wo' ? 'btn_confirmar_wo' : 'btn_confirmar_vencedor';
        const rotulo = motivoTipo === 'wo' ? 'W.O' : 'Vencedor';
        const tituloTexto = motivoTipo === 'wo'
            ? '⚡ **Selecione quem venceu por W.O:** *(sem coin)*'
            : '👑 **Selecione o vencedor da partida:** *(+1 Coin)*';

        const botoes = jogadoresIds.slice(0, 5).map((id, idx) =>
            new ButtonBuilder()
                .setCustomId(`${prefixo}|${id}`)
                .setLabel(`${rotulo} ${idx + 1}`)
                .setStyle(ButtonStyle.Success)
                .setEmoji(motivoTipo === 'wo' ? '⚡' : '👑')
        );

        const listaTexto = jogadoresIds.map((id, idx) => `**${idx + 1}.** <@${id}>`).join('\n');
        const payload = {
            content: `${tituloTexto}\n${listaTexto}`,
            components: [new ActionRowBuilder().addComponents(botoes)],
            ephemeral: true
        };

        return isReply ? interaction.reply(payload).catch(() => {}) : interaction.followUp(payload).catch(() => {});
    }

    async function enviarBlocoLiberarPix(canal, mediadorId, valorApostaBase) {
        const rowLiberarPix = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`btn_liberar_pagamento|${mediadorId}|${valorApostaBase}`)
                .setLabel('Liberar Pix')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('💠')
        );

        await canal.send({
            content: `Aguarde o mediador <@${mediadorId}> liberar sua chave.`,
            components: [rowLiberarPix]
        });
    }

    if (interaction.isButton() && customId === 'btn_fornecer_sala') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.reply({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem fornecer a sala.',
                ephemeral: true
            }).catch(() => {});
        }

        const modalSala = new ModalBuilder()
            .setCustomId('modal_fornecer_sala')
            .setTitle('Fornecer Sala');

        const inputIdSala = new TextInputBuilder()
            .setCustomId('input_id_sala')
            .setLabel('ID da Sala')
            .setPlaceholder('Digite o ID da sala')
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        const inputSenhaSala = new TextInputBuilder()
            .setCustomId('input_senha_sala')
            .setLabel('Senha da Sala')
            .setPlaceholder('Digite a senha da sala')
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        modalSala.addComponents(
            new ActionRowBuilder().addComponents(inputIdSala),
            new ActionRowBuilder().addComponents(inputSenhaSala)
        );

        return interaction.showModal(modalSala);
    }

    if (interaction.isModalSubmit() && customId === 'modal_fornecer_sala') {
        await interaction.deferReply({ ephemeral: true }).catch(() => {});

        const idSala = interaction.fields.getTextInputValue('input_id_sala').trim();
        const senhaSala = interaction.fields.getTextInputValue('input_senha_sala').trim();
        const canalAtual = interaction.channel;

        let valorApostaBase = 0;
        const dadosCanal = confirmadosPartida.get(interaction.channelId);
        if (dadosCanal && dadosCanal.valorAposta) {
            valorApostaBase = parseFloat(dadosCanal.valorAposta);
        } else {
            valorApostaBase = await obterValorBasePartida(canalAtual);
        }

        let valorPremioVencedor = valorApostaBase * 2;
        if (isNaN(valorPremioVencedor) || valorPremioVencedor <= 0) {
            valorPremioVencedor = 2.00;
        }

        const valorFormatadoNome = valorPremioVencedor.toFixed(2).replace('.', '-');
        const novoNomeCanal = `pagar-${valorFormatadoNome}`;

        const embedSala = new EmbedBuilder()
            .setColor(COR_HELLFIRE_VERMELHO)
            .setTitle('🏠 SALA FORNECIDA | HELLFIRE E-SPORTS')
            .addFields(
                { name: '🆔 ID da Sala', value: `\`${idSala}\``, inline: true },
                { name: '🔑 Senha da Sala', value: `\`${senhaSala}\``, inline: true }
            )
            .setFooter({ text: `Mediador: ${user.username} • HELLFIRE E-SPORTS` });

        if (canalAtual) {
            await canalAtual.send({ embeds: [embedSala] }).catch(() => {});
            await canalAtual.setName(novoNomeCanal).catch(err => console.error('Erro ao renomear canal:', err));
        }

        return interaction.editReply({
            content: `✅ **Sala enviada com sucesso!** Canal renomeado para \`#${novoNomeCanal}\`.`
        }).catch(() => {});
    }

    if (interaction.isModalSubmit() && customId === 'modal_config_pix') {
        const chave = interaction.fields.getTextInputValue('input_chave_pix');
        const nome = interaction.fields.getTextInputValue('input_nome_pix');
        const mensagem = interaction.fields.getTextInputValue('input_msg_pix');

        pixConfig[user.id] = { chave, nome, mensagem };
        await salvarPix();

        return interaction.reply({
            content: `✅ **Configuração salva com sucesso!**\n\n🔑 **Chave:** \`${chave}\`\n👤 **Nome:** ${nome}\n📝 **Mensagem:** ${mensagem || 'Nenhuma'}`,
            ephemeral: true
        });
    }

    if (customId === 'btn_config_pix') {
        const modal = new ModalBuilder()
            .setCustomId('modal_config_pix')
            .setTitle('Configuração de Chave Pix');

        const inputChave = new TextInputBuilder()
            .setCustomId('input_chave_pix')
            .setLabel('Sua Chave Pix (Telefone, Email, CPF...)')
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        const inputNome = new TextInputBuilder()
            .setCustomId('input_nome_pix')
            .setLabel('Nome Completo do Titular')
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        const inputMsg = new TextInputBuilder()
            .setCustomId('input_msg_pix')
            .setLabel('Mensagem opcional de pré-pagamento')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(false);

        modal.addComponents(
            new ActionRowBuilder().addComponents(inputChave),
            new ActionRowBuilder().addComponents(inputNome),
            new ActionRowBuilder().addComponents(inputMsg)
        );

        return interaction.showModal(modal);
    }

    if (customId.startsWith('btn_copiar_pix')) {
        const partesCopia = customId.split('|');
        const mediadorAlvoId = partesCopia[1] || '';
        const configPix = obterConfigPixMediador(mediadorAlvoId);

        if (!configPix.chave || configPix.chave === 'Não configurada') {
            return interaction.reply({
                content: '❌ Nenhuma chave Pix configurada para este mediador ainda.',
                ephemeral: true
            }).catch(() => {});
        }

        return interaction.reply({
            content: `${configPix.chave}`,
            ephemeral: true
        }).catch(() => {});
    }

    if (interaction.isStringSelectMenu() && customId === 'menu_aux_partida') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.reply({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem usar este menu.',
                ephemeral: true
            }).catch(() => {});
        }

        const escolha = interaction.values[0];
        if (escolha === 'menu_da_aposta') {
            return responderOpcoesMenuAposta(true);
        }
        if (escolha === 'finalizar_aposta') {
            await interaction.reply({ content: '🗑️ Finalizando aposta e fechando o canal...', ephemeral: true }).catch(() => {});
            setTimeout(async () => {
                await interaction.channel.delete().catch(() => {});
            }, 1500);
            return;
        }
        if (escolha === 'revancha') {
            interaction.customId = 'btn_revancha';
        }
    }

    if (!interaction.deferred && !interaction.replied) {
        await interaction.deferUpdate().catch(() => {});
    }

    if (interaction.customId.startsWith('btn_confirmar_pix_pg|')) {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem confirmar o Pix.',
                ephemeral: true
            }).catch(() => {});
        }

        const jogadorPaganteId = interaction.customId.split('|')[1];
        const canalEstado = estadoPixCanais.get(interaction.channelId) || { jogadores: {} };
        const reg = canalEstado.jogadores[jogadorPaganteId] || {};

        canalEstado.jogadores[jogadorPaganteId] = {
            ...reg,
            status: 'confirmado',
            confirmadoPor: user.id,
            confirmadoEm: Date.now()
        };
        estadoPixCanais.set(interaction.channelId, canalEstado);

        const embedConfirmado = new EmbedBuilder()
            .setColor(COR_HELLFIRE_VERMELHO)
            .setTitle('✅ PIX CONFIRMADO | HELLFIRE E-SPORTS')
            .setDescription(
                `Pagador: <@${jogadorPaganteId}>\n` +
                (reg.nomeInformado ? `Informado: **PG ${String(reg.nomeInformado).toUpperCase()}**\n` : '') +
                `Confirmado por: <@${user.id}>\n` +
                `Status: **Pix confirmado pelo mediador**`
            )
            .setFooter({ text: 'HELLFIRE E-SPORTS • Pagamento validado' });

        await message.edit({
            embeds: [embedConfirmado],
            components: []
        }).catch(() => {});

        return interaction.followUp({
            content: `✅ Pix de <@${jogadorPaganteId}> confirmado!`,
            ephemeral: true
        }).catch(() => {});
    }

    if (interaction.customId === 'btn_menu_da_aposta') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem usar o Menu da Aposta.',
                ephemeral: true
            }).catch(() => {});
        }
        return responderOpcoesMenuAposta(false);
    }

    if (interaction.customId === 'btn_modo_vencedor') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem definir o vencedor.',
                ephemeral: true
            }).catch(() => {});
        }
        return responderSelecaoJogadores('vencedor', false);
    }

    if (interaction.customId === 'btn_modo_wo') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem aplicar W.O.',
                ephemeral: true
            }).catch(() => {});
        }
        return responderSelecaoJogadores('wo', false);
    }

    if (interaction.customId.startsWith('btn_confirmar_vencedor|')) {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem confirmar o vencedor.',
                ephemeral: true
            }).catch(() => {});
        }

        const vencedorId = interaction.customId.split('|')[1];
        const jogadoresIds = await obterJogadoresDaPartida();
        const perdedoresIds = jogadoresIds.filter(id => id !== vencedorId);

        const perfilVencedor = obterPerfilJogador(global.statsJogadores, vencedorId);
        perfilVencedor.vitorias = (perfilVencedor.vitorias || 0) + 1;
        perfilVencedor.consecutivas = (perfilVencedor.consecutivas || 0) + 1;
        perfilVencedor.coins = (perfilVencedor.coins || 0) + 1;

        for (const perdId of perdedoresIds) {
            const perfilPerdedor = obterPerfilJogador(global.statsJogadores, perdId);
            perfilPerdedor.derrotas = (perfilPerdedor.derrotas || 0) + 1;
            perfilPerdedor.consecutivas = 0;
        }

        salvarStats(global.statsJogadores);

        const embedVitoria = new EmbedBuilder()
            .setColor(COR_HELLFIRE_VERMELHO)
            .setTitle('🏆 VENCEDOR DEFINIDO | HELLFIRE E-SPORTS')
            .setDescription(
                `• **Vencedor:** <@${vencedorId}>\n` +
                `• **Premiação:** **+1 Coin** *(Total: **${perfilVencedor.coins}**)*\n` +
                `• **Sequência:** **${perfilVencedor.consecutivas}** consecutiva(s)`
            )
            .setFooter({ text: 'Use .p para consultar o histórico completo' });

        await interaction.channel.send({
            content: `<@${vencedorId}>`,
            embeds: [embedVitoria]
        }).catch(() => {});

        await interaction.followUp({
            content: `✅ Vitória registrada para <@${vencedorId}> (+1 Coin) e derrota aplicada aos demais jogadores.`,
            ephemeral: true
        }).catch(() => {});
        return;
    }

    if (interaction.customId.startsWith('btn_confirmar_wo|')) {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem confirmar o W.O.',
                ephemeral: true
            }).catch(() => {});
        }

        const vencedorId = interaction.customId.split('|')[1];
        const jogadoresIds = await obterJogadoresDaPartida();
        const perdedoresIds = jogadoresIds.filter(id => id !== vencedorId);

        const perfilVencedor = obterPerfilJogador(global.statsJogadores, vencedorId);
        perfilVencedor.vitorias = (perfilVencedor.vitorias || 0) + 1;
        perfilVencedor.consecutivas = (perfilVencedor.consecutivas || 0) + 1;

        for (const perdId of perdedoresIds) {
            const perfilPerdedor = obterPerfilJogador(global.statsJogadores, perdId);
            perfilPerdedor.derrotas = (perfilPerdedor.derrotas || 0) + 1;
            perfilPerdedor.consecutivas = 0;
        }

        salvarStats(global.statsJogadores);

        const embedWo = new EmbedBuilder()
            .setColor(COR_HELLFIRE_VERMELHO)
            .setTitle('⚡ VITÓRIA POR W.O | HELLFIRE E-SPORTS')
            .setDescription(
                `• **Vencedor por W.O:** <@${vencedorId}>\n` +
                `• **Coins:** **Sem coin** nesta modalidade\n` +
                `• **Sequência:** **${perfilVencedor.consecutivas}** consecutiva(s)`
            )
            .setFooter({ text: 'Use .p para consultar o histórico completo' });

        await interaction.channel.send({
            content: `<@${vencedorId}>`,
            embeds: [embedWo]
        }).catch(() => {});

        await interaction.followUp({
            content: `✅ W.O registrado para <@${vencedorId}> (sem coin).`,
            ephemeral: true
        }).catch(() => {});
        return;
    }

    if (interaction.customId === 'btn_revancha') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem iniciar revancha.',
                ephemeral: true
            }).catch(() => {});
        }

        estadoPixCanais.delete(interaction.channelId);

        const mediadorId = await obterMediadorDaPartida();
        const valorApostaBase = await obterValorBasePartida();
        const jogadoresIds = await obterJogadoresDaPartida();
        const statusJogadoresTexto = jogadoresIds.length > 0
            ? jogadoresIds.map(id => `<@${id}>`).join(' vs ')
            : 'Jogadores';

        const dadosCanal = confirmadosPartida.get(interaction.channelId) || {};
        const tipoPartida = dadosCanal.tipoPartida || 'Mobile';
        const modoTexto = dadosCanal.modoTexto || '1x1';
        const selecaoTexto = dadosCanal.selecaoTexto || tipoPartida;
        const valorTotalPartida = Number((valorApostaBase + taxaAdmFixa).toFixed(2));

        try {
            const mensagens = await interaction.channel.messages.fetch({ limit: 30 });
            await interaction.channel.bulkDelete(mensagens, true).catch(() => {});
        } catch (err) {
            console.error('Erro ao limpar canal na revancha:', err);
        }

        const embedRevancha = new EmbedBuilder()
            .setTitle(`🔁 REVANCHE • ${tipoPartida} | HELLFIRE E-SPORTS`)
            .setColor(COR_HELLFIRE_VERMELHO)
            .addFields(
                { name: `${EMOJI_FORMATO} Formato`, value: `Free Fire • ${tipoPartida} • ${modoTexto}`, inline: false },
                { name: `${EMOJI_MOEDAS} Preço`, value: `${formatarMoeda(valorApostaBase)} (+ ${formatarMoeda(taxaAdmFixa)} Taxa ADM) = **${formatarMoeda(valorTotalPartida)}**`, inline: false },
                { name: `${EMOJI_COROA} Jogadores`, value: statusJogadoresTexto, inline: false },
                { name: '🛡️ Mediador', value: `<@${mediadorId}>`, inline: false }
            );

        const rowBotoesRevancha = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('btn_painel_mediador').setLabel('Painel do mediador').setStyle(ButtonStyle.Primary).setEmoji('🔧'),
            new ButtonBuilder().setCustomId('btn_fornecer_sala').setLabel('Fornecer sala').setStyle(ButtonStyle.Secondary)
        );

        await interaction.channel.send({
            content: `🛡️ <@${mediadorId}> | ${statusJogadoresTexto}`,
            embeds: [embedRevancha],
            components: [rowBotoesRevancha, criarMenuAuxiliarPartida()]
        }).catch(() => {});

        await enviarBlocoLiberarPix(interaction.channel, mediadorId, valorApostaBase).catch(() => {});
        return;
    }

    // Após confirmar -> sem imagem grande para não poluir
    async function enviarPainelProfissionalPartida(canal, tipoPartida, modoTexto, statusJogadoresTexto, valorApostaBase, selecaoTexto) {
        estadoPixCanais.delete(canal.id);

        try {
            const mensagens = await canal.messages.fetch({ limit: 20 });
            await canal.bulkDelete(mensagens, true).catch(() => {});
        } catch (e) {
            console.error('Erro ao limpar mensagens do canal:', e);
        }

        let mediadorId = user.id;
        if (Array.isArray(filaMediadores) && filaMediadores.length > 0) {
            mediadorId = filaMediadores.shift();
            filaMediadores.push(mediadorId);
        }

        try {
            await canal.permissionOverwrites.edit(mediadorId, {
                ViewChannel: true,
                SendMessages: true,
                ReadMessageHistory: true,
                ManageMessages: true
            });
        } catch (err) {
            console.error('Erro ao liberar permissão do mediador no canal:', err);
        }

        const atual = confirmadosPartida.get(canal.id) || {};
        confirmadosPartida.set(canal.id, {
            ...atual,
            modoTexto,
            valorAposta: valorApostaBase,
            tipoPartida,
            selecaoTexto,
            mediadorDesignado: mediadorId
        });

        const valorTotalPartida = Number((parseFloat(valorApostaBase) + taxaAdmFixa).toFixed(2));

        const embedOficial = new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} ${tipoPartida} | HELLFIRE E-SPORTS`)
            .setColor(COR_HELLFIRE_VERMELHO)
            .addFields(
                { name: `${EMOJI_FORMATO} Formato`, value: 'Free Fire', inline: false },
                { name: `${EMOJI_FORMATO} Tipo`, value: tipoPartida, inline: false },
                { name: `${EMOJI_FORMATO} Modo`, value: modoTexto, inline: false },
                { name: `${EMOJI_FORMATO} Seleção`, value: selecaoTexto, inline: false },
                { name: `${EMOJI_MOEDAS} Preço`, value: `${formatarMoeda(valorApostaBase)} (+ ${formatarMoeda(taxaAdmFixa)} Taxa ADM) = **${formatarMoeda(valorTotalPartida)}**`, inline: false },
                { name: `${EMOJI_COROA} Jogadores`, value: statusJogadoresTexto, inline: false },
                { name: '🛡️ Mediador', value: `<@${mediadorId}>`, inline: false }
            );

        const rowBotoesSala = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('btn_painel_mediador').setLabel('Painel do mediador').setStyle(ButtonStyle.Primary).setEmoji('🔧'),
            new ButtonBuilder().setCustomId('btn_fornecer_sala').setLabel('Fornecer sala').setStyle(ButtonStyle.Secondary)
        );

        await canal.send({
            content: `🛡️ <@${mediadorId}> | ${statusJogadoresTexto}`,
            embeds: [embedOficial],
            components: [rowBotoesSala, criarMenuAuxiliarPartida()]
        });

        await enviarBlocoLiberarPix(canal, mediadorId, valorApostaBase);
    }

    // Antes de confirmar (ao puxar/abrir a confirmação) -> imagem grande
    async function criarCanalPrivadoEEnviarConfirmacao(jogadoresIds, modoTexto, valorAposta, tipoPartida, selecaoTexto, opcaoEscolhida = 'normal') {
        try {
            const mediadorDesignado = (Array.isArray(filaMediadores) && filaMediadores.length > 0) ? filaMediadores[0] : null;

            const permissionOverwrites = [
                { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages] }
            ];

            for (const id of jogadoresIds) {
                permissionOverwrites.push({
                    id,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
                });
            }

            if (mediadorDesignado) {
                permissionOverwrites.push({
                    id: mediadorDesignado,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages]
                });
            }

            const numeroAleatorio = Math.floor(Math.random() * 90000) + 10000;
            const opcaoFormatada = String(opcaoEscolhida).toLowerCase().replace(/\s+/g, '-');
            const nomeCanal = `fila-${numeroAleatorio}-${opcaoFormatada}`;

            const canalPrivado = await guild.channels.create({
                name: nomeCanal,
                type: ChannelType.GuildText,
                parent: interaction.channel ? interaction.channel.parentId : null,
                permissionOverwrites
            });

            const valorTotalPartida = Number((parseFloat(valorAposta) + taxaAdmFixa).toFixed(2));
            const statusJogadores = jogadoresIds.map(id => `🔴 <@${id}>`).join('\n');

            const embedConfirmacao = new EmbedBuilder()
                .setColor(COR_HELLFIRE_VERMELHO)
                .setTitle(`${EMOJI_COROA} HELLFIRE E-SPORTS | Confirmação de Partida 🎮`)
                .setImage(GIF_HELLFIRE_IMAGEM)
                .setDescription(`${EMOJI_FORMATO} Modo: ${modoTexto} (${tipoPartida}) - ${opcaoEscolhida}\n${EMOJI_MOEDAS} Preço: ${formatarMoeda(valorAposta)} (Taxa ADM: ${formatarMoeda(taxaAdmFixa)}) | Total: **${formatarMoeda(valorTotalPartida)}**`)
                .addFields(
                    { name: `${EMOJI_COROA} Jogadores`, value: statusJogadores, inline: false },
                    ...(mediadorDesignado ? [{ name: '🛡️ Mediador', value: `<@${mediadorDesignado}>`, inline: false }] : [])
                )
                .setFooter({ text: 'Todos os jogadores devem clicar em Confirmar para iniciar.' });

            const rowConfirm = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`btn_confirmar_${modoTexto.toLowerCase().replace(/\s+/g, '')}`).setLabel('Confirmar').setStyle(ButtonStyle.Success).setEmoji('✅'),
                new ButtonBuilder().setCustomId('btn_cancelar_partida_privada').setLabel('Cancelar').setStyle(ButtonStyle.Danger).setEmoji('✖️')
            );

            confirmadosPartida.set(canalPrivado.id, { jogadoresIds, modoTexto, valorAposta, tipoPartida, selecaoTexto, opcaoEscolhida, mediadorDesignado });

            const mencoes = [
                ...jogadoresIds.map(id => `<@${id}>`),
                ...(mediadorDesignado ? [`<@${mediadorDesignado}>`] : [])
            ].join(' ');

            await canalPrivado.send({
                content: mencoes,
                embeds: [embedConfirmacao],
                components: [rowConfirm]
            });
        } catch (error) {
            console.error('Erro ao criar canal privado de confirmação:', error);
        }
    }

    if (customId.startsWith('btn_confirmar_')) {
        const embed = message.embeds[0];
        if (!embed) return;

        const fieldJogadores = embed.fields.find(f => f.name.toLowerCase().includes('jogadores'));
        if (!fieldJogadores) return;

        let linhas = fieldJogadores.value.split('\n');
        let atualizou = false;

        linhas = linhas.map(linha => {
            if (linha.includes(user.id) && linha.includes('🔴')) {
                atualizou = true;
                return linha.replace('🔴', '🟢');
            }
            return linha;
        });

        if (!atualizou) {
            return interaction.followUp({ content: '⚠️ Você já confirmou ou não faz parte desta partida.', ephemeral: true }).catch(() => {});
        }

        const novoEmbed = EmbedBuilder.from(embed)
            .setFields(
                embed.fields.map(f => f.name.toLowerCase().includes('jogadores') ? { ...f, value: linhas.join('\n'), inline: false } : { ...f, inline: false })
            );

        const todosConfirmaram = !linhas.some(l => l.includes('🔴'));

        if (todosConfirmaram) {
            const descOriginal = embed.description || '';
            const valorMatch = descOriginal.match(/R\$\s*([\d,.]+)/);
            const valorAposta = valorMatch ? parseFloat(valorMatch[1].replace(/\./g, '').replace(',', '.')) : 0;

            let modoPartida = '2x2';
            if (descOriginal.includes('3x3')) modoPartida = '3x3';
            else if (descOriginal.includes('4x4')) modoPartida = '4x4';
            else if (descOriginal.includes('1x1')) modoPartida = '1x1';

            let tipoPartida = 'Mobile';
            let selecaoTexto = 'Mobile';
            if (descOriginal.includes('(Emu)')) {
                tipoPartida = 'Emu';
                selecaoTexto = '1 Emu';
            } else if (descOriginal.includes('(Misto)')) {
                tipoPartida = 'Misto';
                selecaoTexto = 'Misto';
            }

            const jogadoresMencionados = linhas.map(l => {
                const match = l.match(/<@!?(\d+)>/);
                return match ? `<@${match[1]}>` : null;
            }).filter(Boolean).join(' vs ');

            await enviarPainelProfissionalPartida(interaction.channel, tipoPartida, modoPartida, jogadoresMencionados || 'Jogadores', valorAposta, selecaoTexto);
        } else {
            await message.edit({ embeds: [novoEmbed], components: message.components }).catch(() => {});
        }
        return;
    }

    if (interaction.customId.startsWith('btn_liberar_pagamento')) {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({ content: '❌ **Acesso Negado:** Apenas o mediador responsável por esta partida ou administradores podem liberar o Pix.', ephemeral: true }).catch(() => {});
        }

        const partesPix = interaction.customId.split('|');
        let mediadorId = partesPix[1] || await obterMediadorDaPartida();
        const configPix = obterConfigPixMediador(mediadorId);

        let valorApostaBase = partesPix[2] ? parseFloat(partesPix[2]) : await obterValorBasePartida();
        if (isNaN(valorApostaBase)) valorApostaBase = 0.20;

        const valorTotalPartida = Number((valorApostaBase + taxaAdmFixa).toFixed(2));
        const mensagemExtra = configPix.mensagem
            ? `${configPix.mensagem}\nApós pagar, envie **PG NOME E SOBRENOME** ou o print do comprovante.`
            : 'Após pagar, envie **PG NOME E SOBRENOME** ou o print do comprovante.';

        const embedPix = new EmbedBuilder()
            .setColor(COR_HELLFIRE_VERMELHO)
            .setTitle(`${EMOJI_MOEDAS} PAGAMENTO VIA PIX`)
            .setDescription(
                `${configPix.nome}\n` +
                `\`${configPix.chave}\`\n` +
                `Valor a ser pago: **${formatarMoeda(valorTotalPartida)}** por jogador\n\n` +
                `${mensagemExtra}`
            );

        const rowCopiarPix = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`btn_copiar_pix|${mediadorId}`)
                .setLabel('Copiar Chave Pix')
                .setStyle(ButtonStyle.Success)
                .setEmoji('💠')
        );

        await interaction.channel.send({
            embeds: [embedPix],
            components: [rowCopiarPix]
        }).catch(() => {});

        const qrCodeUrl = gerarUrlQrCodePadrao();
        const embedQr = new EmbedBuilder()
            .setColor('#ffffff')
            .setImage(qrCodeUrl);

        await interaction.channel.send({ embeds: [embedQr] }).catch(() => {});
        return;
    }

    if (customId === 'btn_cancelar_partida_privada') {
        const ehParticipante = await verificarSeEhParticipante();
        const temPermissaoAdminOuMediador = await verificarPermissaoMediadorOuAdmin();

        let temPendenciaVermelha = false;
        if (message && message.embeds && message.embeds[0]) {
            const campoJogadores = message.embeds[0].fields.find(f => f.name.toLowerCase().includes('jogadores'));
            if (campoJogadores && campoJogadores.value.includes('🔴')) {
                temPendenciaVermelha = true;
            }
        }

        if (!temPendenciaVermelha && !temPermissaoAdminOuMediador) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** A partida já foi confirmada. Apenas o mediador responsável ou administradores podem cancelar esta partida.',
                ephemeral: true
            }).catch(() => {});
        }

        if (temPendenciaVermelha && !ehParticipante && !temPermissaoAdminOuMediador) {
            return interaction.followUp({
                content: '❌ **Acesso Negado:** Apenas os jogadores participantes desta partida podem cancelá-la.',
                ephemeral: true
            }).catch(() => {});
        }

        await interaction.channel.send('⚠️ Partida cancelada. Fechando canal em instantes...').catch(() => {});
        setTimeout(async () => {
            await interaction.channel.delete().catch(() => {});
        }, 2000);
        return;
    }

    if (customId === 'btn_painel_mediador') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({ content: '❌ **Acesso Negado:** Você não tem permissão para abrir o painel do mediador.', ephemeral: true }).catch(() => {});
        }

        await enviarPainelAcoesMediador(interaction.channel, user.id).catch(() => {});
        return;
    }

    if (interaction.customId === 'btn_cancelar_fila' || interaction.customId === 'btn_finalizar_aposta') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({ content: '❌ **Acesso Negado:** Apenas mediadores ou administradores podem finalizar a aposta.', ephemeral: true }).catch(() => {});
        }

        await interaction.channel.send('🗑️ Aposta finalizada pelo mediador. Fechando canal...').catch(() => {});
        setTimeout(async () => {
            await interaction.channel.delete().catch(() => {});
        }, 2000);
        return;
    }

    const chaveFilaMista = customId.split('_')[0];
    if (filasMistas && filasMistas[chaveFilaMista]) {
        const fila = filasMistas[chaveFilaMista];
        const partes = customId.split('_');
        const acao = partes[1];

        if (acao === 'emu') {
            if (!Array.isArray(filaMediadores) || filaMediadores.length === 0) {
                return interaction.followUp({
                    content: '❌ **Atenção:** Não há nenhum mediador na fila no momento! Aguarde um ADM entrar para poder apostar.',
                    ephemeral: true
                }).catch(() => {});
            }

            if (!fila.emus) fila.emus = [];
            if (fila.emus.includes(user.id)) {
                return interaction.followUp({ content: '❌ Você já está nesta fila!', ephemeral: true }).catch(() => {});
            }

            let totalFilasUsuario = 0;
            for (const fKey in filasMistas) {
                if (filasMistas[fKey].emus && filasMistas[fKey].emus.includes(user.id)) totalFilasUsuario++;
            }
            if (global.filasGlobais) {
                for (const [, lista] of global.filasGlobais.entries()) {
                    if (lista.some(j => j.id === user.id)) totalFilasUsuario++;
                }
            }
            if (totalFilasUsuario >= 3) {
                return interaction.followUp({ content: '❌ Você já atingiu o limite máximo de 3 filas simultâneas!', ephemeral: true }).catch(() => {});
            }

            if (fila.emus.length >= (fila.maxTotal || 2)) {
                return interaction.followUp({ content: '❌ As vagas já estão esgotadas!', ephemeral: true }).catch(() => {});
            }

            fila.emus.push(user.id);

            if (typeof atualizarPainelMisto === 'function') {
                await atualizarPainelMisto(interaction, chaveFilaMista);
            } else {
                const listaTexto = fila.emus.map((id, index) => `🔴 <@${id}> | ${index + 1}º Emu`).join('\n');
                const embedAtualizada = montarEmbedFilaPadrao(fila.formato, fila.formato, fila.valor, listaTexto);
                await message.edit({ embeds: [embedAtualizada], components: [criarBotoesFilaMista(chaveFilaMista)] }).catch(() => {});
            }

            if (fila.emus.length >= (fila.maxTotal || 2)) {
                const jogadoresPartida = [...fila.emus];
                fila.emus = [];

                const embedVazio = montarEmbedFilaPadrao(fila.formato, fila.formato, fila.valor, 'Sem jogadores...');
                await message.edit({ embeds: [embedVazio], components: [criarBotoesFilaMista(chaveFilaMista)] }).catch(() => {});
                await criarCanalPrivadoEEnviarConfirmacao(jogadoresPartida, fila.formato, fila.valor, 'Misto', 'Misto', 'misto');
            }
        } else if (acao === 'sair') {
            if (!fila.emus || !fila.emus.includes(user.id)) {
                return interaction.followUp({ content: '⚠️ Você não está nesta fila.', ephemeral: true }).catch(() => {});
            }
            fila.emus = fila.emus.filter(id => id !== user.id);
            await interaction.followUp({ content: '🚪 Você saiu da fila.', ephemeral: true }).catch(() => {});
            if (typeof atualizarPainelMisto === 'function') {
                await atualizarPainelMisto(interaction, chaveFilaMista);
            } else {
                const listaTexto = fila.emus.length > 0
                    ? fila.emus.map((id, index) => `🔴 <@${id}> | ${index + 1}º Emu`).join('\n')
                    : 'Sem jogadores...';
                const embedAtualizada = montarEmbedFilaPadrao(fila.formato, fila.formato, fila.valor, listaTexto);
                await message.edit({ embeds: [embedAtualizada], components: [criarBotoesFilaMista(chaveFilaMista)] }).catch(() => {});
            }
        }
        return;
    }

    if (customId.includes('|')) {
        const partes = customId.split('|');
        if (partes.length < 4) return;

        const [acao, modo, valorStr, opcaoEscolhida] = partes;
        const valor = parseFloat(valorStr);
        const chaveFila = `${message.id}`;
        const maxJogadores = limitesFila[modo.toLowerCase()] || 2;
        const infoFormato = detectarFormatoCanal(modo, interaction.channel);

        if (!global.filasGlobais) global.filasGlobais = new Map();
        if (!global.filasGlobais.has(chaveFila)) global.filasGlobais.set(chaveFila, []);
        const listaJogadores = global.filasGlobais.get(chaveFila);

        if (acao === 'entrar') {
            if (!Array.isArray(filaMediadores) || filaMediadores.length === 0) {
                return interaction.followUp({
                    content: '❌ **Atenção:** Não há nenhum mediador na fila no momento! Aguarde um ADM entrar para poder apostar.',
                    ephemeral: true
                }).catch(() => {});
            }

            if (listaJogadores.some(j => j.id === user.id)) {
                return interaction.followUp({ content: '❌ Você já está nesta fila!', ephemeral: true }).catch(() => {});
            }

            let totalFilasUsuario = 0;
            for (const fKey in filasMistas) {
                if (filasMistas[fKey].emus && filasMistas[fKey].emus.includes(user.id)) totalFilasUsuario++;
            }
            for (const [, lista] of global.filasGlobais.entries()) {
                if (lista.some(j => j.id === user.id)) totalFilasUsuario++;
            }
            if (totalFilasUsuario >= 3) {
                return interaction.followUp({ content: '❌ Você já atingiu o limite máximo de 3 filas simultâneas!', ephemeral: true }).catch(() => {});
            }

            listaJogadores.push({ id: user.id, opcao: opcaoEscolhida });
        } else if (acao === 'sair') {
            const index = listaJogadores.findIndex(j => j.id === user.id);
            if (index !== -1) {
                listaJogadores.splice(index, 1);
                await interaction.followUp({ content: '🚪 Você saiu da fila.', ephemeral: true }).catch(() => {});
            } else {
                return interaction.followUp({ content: '❌ Você não está nesta fila!', ephemeral: true }).catch(() => {});
            }
        }

        const textoJogadores = listaJogadores.length > 0
            ? listaJogadores.map(j => `<@${j.id}> | ${j.opcao}`).join('\n')
            : 'Sem jogadores...';

        const novoEmbed = montarEmbedFilaPadrao(modo, infoFormato.labelFormato, valor, textoJogadores);
        await message.edit({ embeds: [novoEmbed] }).catch(() => {});

        if (listaJogadores.length >= maxJogadores) {
            const jogadoresPartida = [...listaJogadores];
            global.filasGlobais.set(chaveFila, []);

            const embedVazio = montarEmbedFilaPadrao(modo, infoFormato.labelFormato, valor, 'Sem jogadores...');
            await message.edit({ embeds: [embedVazio] }).catch(() => {});

            const idsJogadores = jogadoresPartida.map(j => j.id);
            await criarCanalPrivadoEEnviarConfirmacao(
                idsJogadores,
                modo,
                valor,
                infoFormato.tipoPartida,
                infoFormato.selecaoTexto,
                opcaoEscolhida
            );
        }
        return;
    }

    if (['btn_entrar_fila', 'btn_sair_fila', 'btn_atualizar_fila', 'btn_reset_fila'].includes(customId)) {
        if (!Array.isArray(filaMediadores)) return;

        if (customId === 'btn_entrar_fila') {
            if (!filaMediadores.includes(user.id)) {
                filaMediadores.push(user.id);
            }
        } else if (customId === 'btn_sair_fila') {
            const idx = filaMediadores.indexOf(user.id);
            if (idx !== -1) {
                filaMediadores.splice(idx, 1);
            }
        } else if (customId === 'btn_reset_fila') {
            if (!verificarSeEhDonoOuVice()) {
                return interaction.followUp({
                    content: '❌ **Acesso Negado:** Você não possui o cargo adequado (Dono ou Vice-Dono) para resetar a fila de mediadores!',
                    ephemeral: true
                }).catch(() => {});
            }

            filaMediadores.length = 0;
            await interaction.followUp({
                content: '🔄 **Fila resetada com sucesso** pelo Dono/Vice-Dono.',
                ephemeral: true
            }).catch(() => {});
        }

        if (typeof atualizarPainelMediadoresPorMensagem === 'function') {
            await atualizarPainelMediadoresPorMensagem(interaction.message);
        }
        return;
    }

    if (customId === 'btn_testar_pix') {
        const config = pixConfig[user.id] || Object.values(pixConfig)[0];
        if (!config || !config.chave) {
            return interaction.followUp({ content: '❌ Nenhuma chave Pix configurada!', ephemeral: true }).catch(() => {});
        }
        return interaction.followUp({ content: `🧪 **Pix OK!** Chave: \`${config.chave}\``, ephemeral: true }).catch(() => {});
    }

    if (customId === 'fechar_ticket') {
        await interaction.followUp({ content: '🔒 Fechando canal em instantes...', ephemeral: true }).catch(() => {});
        setTimeout(async () => {
            await interaction.channel.delete().catch(() => {});
        }, 3000);
        return;
    }
}

module.exports = {
    handleButtonInteraction,
    enviarPainelAcoesMediador,
    processarComandosSala,
    processarMensagemPagamentoPG,
    carregarStats,
    salvarStats,
    obterPerfilJogador,
    montarEmbedPerfil,
    criarBotoesFilaMista
};
