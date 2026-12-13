const { EmbedBuilder, ChannelType, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');

const GIF_SAMURAI_THUMBNAIL = 'https://i.postimg.cc/mrQXnhwx/ezgif-26aec8508db04754.gif?v=2';
const EMOJI_COROA = '<a:jogadores:1545612976877346826>';
const EMOJI_FORMATO = '<a:formato:1545612907763728424>';
const EMOJI_MOEDAS = '<a:moedas:1545612654746411048>';

function gerarUrlQrCodePadrao() {
    const dadoQr = encodeURIComponent('SAMURAI-ESPORTS-PIX-EXEMPLO');
    return `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${dadoQr}&color=000000&bgcolor=ffffff&margin=2&ecc=M`;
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

    function montarEmbedFilaPadrao(tituloModo, formatoTexto, valorBase, listaJogadoresTexto = 'Sem jogadores...') {
        const tituloFinal = formatoTexto || `${String(tituloModo).toUpperCase()}`;
        return new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} ${tituloFinal} | SAMURAI E-SPORTS`)
            .setThumbnail(GIF_SAMURAI_THUMBNAIL)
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
        return primeiraConfig || { chave: 'Não configurada', nome: 'SAMURAI E-SPORTS', mensagem: '' };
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

    // Botão verde "Copiar Chave Pix" -> responde apenas para quem clicou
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

    if (!interaction.deferred && !interaction.replied) {
        await interaction.deferUpdate().catch(() => {});
    }

    async function enviarPainelProfissionalPartida(canal, tipoPartida, modoTexto, statusJogadoresTexto, valorApostaBase, selecaoTexto) {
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

        // Garante que o ADM designado tenha acesso total ao canal da sala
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

        const valorTotalPartida = Number((parseFloat(valorApostaBase) + taxaAdmFixa).toFixed(2));

        const embedOficial = new EmbedBuilder()
            .setTitle(`${EMOJI_COROA} ${tipoPartida} | SAMURAI E-SPORTS`)
            .setThumbnail(GIF_SAMURAI_THUMBNAIL)
            .setColor('#1f2023')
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
            components: [rowBotoesSala]
        });

        // Aguarda o mediador liberar o Pix para evitar vários pagamentos embolados no banco
        const rowLiberarPix = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('btn_liberar_pagamento')
                .setLabel('Liberar Pix')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('💠')
        );

        await canal.send({
            content: `Aguarde o mediador <@${mediadorId}> liberar sua chave.`,
            components: [rowLiberarPix]
        });
    }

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
                .setColor('#2b2d31')
                .setTitle(`${EMOJI_COROA} SAMURAI E-SPORTS | Confirmação de Partida 🎮`)
                .setThumbnail(GIF_SAMURAI_THUMBNAIL)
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
            .setThumbnail(GIF_SAMURAI_THUMBNAIL)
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

    if (customId === 'btn_liberar_pagamento') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({ content: '❌ **Acesso Negado:** Apenas o mediador responsável por esta partida ou administradores podem liberar o Pix.', ephemeral: true }).catch(() => {});
        }

        let mediadorId = (Array.isArray(filaMediadores) && filaMediadores.length > 0) ? filaMediadores[0] : user.id;
        if (message && message.embeds && message.embeds[0]) {
            const campoMed = message.embeds[0].fields.find(f => f.name.toLowerCase().includes('mediador'));
            if (campoMed) {
                const match = campoMed.value.match(/<@!?(\d+)>/);
                if (match) mediadorId = match[1];
            }
        } else if (message && message.content) {
            const matchContent = message.content.match(/<@!?(\d+)>/);
            if (matchContent) mediadorId = matchContent[1];
        }

        const configPix = obterConfigPixMediador(mediadorId);

        let valorApostaBase = 0.20;
        if (interaction.channel) {
            const mensagensRecentes = await interaction.channel.messages.fetch({ limit: 10 }).catch(() => null);
            if (mensagensRecentes) {
                const msgComPreco = mensagensRecentes.find(m => m.embeds && m.embeds[0] && m.embeds[0].fields.some(f => f.name.toLowerCase().includes('preço') || f.name.toLowerCase().includes('valor')));
                if (msgComPreco) {
                    const campoValor = msgComPreco.embeds[0].fields.find(f => f.name.toLowerCase().includes('preço') || f.name.toLowerCase().includes('valor'));
                    if (campoValor) {
                        const match = campoValor.value.match(/R\$\s*([\d,.]+)/);
                        if (match) valorApostaBase = parseFloat(match[1].replace(/\./g, '').replace(',', '.'));
                    }
                }
            }
        }

        const valorTotalPartida = Number((valorApostaBase + taxaAdmFixa).toFixed(2));
        const mensagemExtra = configPix.mensagem
            ? `${configPix.mensagem}\nApós pagar, envie **PG NOME E SOBRENOME** ou o print do comprovante.`
            : 'Após pagar, envie **PG NOME E SOBRENOME** ou o print do comprovante.';

        const embedPix = new EmbedBuilder()
            .setColor('#1f2023')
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

    if (customId === 'btn_fornecer_sala') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({ content: '❌ **Acesso Negado:** Apenas o mediador responsável ou administradores podem fornecer a sala.', ephemeral: true }).catch(() => {});
        }

        try {
            let valorApostaBase = 0;
            if (message && message.embeds && message.embeds[0]) {
                const campoValor = message.embeds[0].fields.find(f => f.name.toLowerCase().includes('valor') || f.name.toLowerCase().includes('preço'));
                if (campoValor) {
                    const match = campoValor.value.match(/R\$\s*([\d,.]+)/);
                    if (match) valorApostaBase = parseFloat(match[1].replace(/\./g, '').replace(',', '.'));
                }
            }

            let valorPremioVencedor = valorApostaBase * 2;
            if (isNaN(valorPremioVencedor) || valorPremioVencedor <= 0) {
                valorPremioVencedor = 2.00;
            }

            const valorFormatadoNome = valorPremioVencedor.toFixed(2).replace('.', '-');
            const novoNomeCanal = `pagar-${valorFormatadoNome}`;

            await interaction.channel.setName(novoNomeCanal).catch(err => console.error('Erro ao renomear canal:', err));

            await interaction.followUp({
                content: `✅ **Sala fornecida com sucesso!** O canal foi renomeado para \`#${novoNomeCanal}\`.`,
                ephemeral: true
            }).catch(() => {});
        } catch (error) {
            console.error('Erro ao processar o botão fornecer sala:', error);
            await interaction.followUp({ content: '❌ Ocorreu um erro ao renomear o canal.', ephemeral: true }).catch(() => {});
        }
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

        const rowMediador = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('btn_cancelar_fila').setLabel('Cancelar fila').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('btn_finalizar_fila').setLabel('Finalizar fila').setStyle(ButtonStyle.Success)
        );

        await interaction.channel.send({
            content: '⚙️ **Painel do Mediador**\n> Selecione uma ação abaixo.',
            components: [rowMediador]
        }).catch(() => {});
        return;
    }

    if (customId === 'btn_cancelar_fila' || customId === 'btn_finalizar_fila') {
        const temPermissao = await verificarPermissaoMediadorOuAdmin();
        if (!temPermissao) {
            return interaction.followUp({ content: '❌ **Acesso Negado:** Apenas mediadores ou administradores podem usar estes controles.', ephemeral: true }).catch(() => {});
        }

        if (customId === 'btn_cancelar_fila') {
            await interaction.channel.send('⚠️ Fila cancelada pelo mediador. Fechando canal...').catch(() => {});
            setTimeout(async () => {
                await interaction.channel.delete().catch(() => {});
            }, 2000);
        } else {
            await interaction.channel.send('✅ Partida finalizada com sucesso!').catch(() => {});
        }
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
            }

            if (fila.emus.length >= (fila.maxTotal || 2)) {
                const jogadoresPartida = [...fila.emus];
                fila.emus = [];

                const embedVazio = montarEmbedFilaPadrao(fila.formato, fila.formato, fila.valor, 'Sem jogadores...');
                await message.edit({ embeds: [embedVazio] }).catch(() => {});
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

module.exports = { handleButtonInteraction };
