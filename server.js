require('dotenv').config();
const express = require('express');
const mysql = require('mysql2');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// Serve static files from the current directory
app.use(express.static(__dirname));

// Redirect root to login.html
app.get('/', (req, res) => {
    res.redirect('/login.html');
});

// Database Connection
const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME
});

db.connect((err) => {
    if (err) {
        console.error('Erro ao conectar ao MySQL:', err);
        return;
    }
    console.log('Conectado ao banco de dados MySQL.');
});

// Route: POST /pagamento
// Triggers the PaySuite C2B API
app.post('/api/pagamento', async (req, res) => {
    const { telefone, valor, referencia, estafeta_id } = req.body;

    if (!telefone || !valor) {
        return res.status(400).json({ error: 'Telefone e valor são obrigatórios.' });
    }

    try {
        console.log(`Iniciando pagamento: Ref ${referencia}, Valor ${valor}, Tel ${telefone}`);

        const response = await axios.post('https://api.paysuite.tech/v1/payment/request', {
            service_id: process.env.PAYSUITE_SERVICE_ID,
            amount: parseFloat(valor),
            msisdn: telefone,
            reference: referencia || `GC-${Date.now()}`,
            webhook: process.env.WEBHOOK_URL,
            cancel_url: 'https://gocourier-two.vercel.app/dropshipper.html',
            success_url: 'https://gocourier-two.vercel.app/dropshipper.html?payment=success'
        }, {
            headers: {
                'Authorization': `Bearer ${process.env.PAYSUITE_API_KEY}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        });

        console.log('Resposta da PaySuite:', response.data);

        // The PaySuite API returns a checkout_url or url in their response
        const checkoutUrl = response.data.checkout_url || response.data.url || response.data.data?.checkout_url;

        if (checkoutUrl) {
            res.json({ 
                message: 'Checkout iniciado.', 
                payment_url: checkoutUrl 
            });
        } else {
            res.status(400).json({ 
                error: 'Link de checkout não retornado pela PaySuite.',
                details: response.data 
            });
        }
    } catch (error) {
        const errorData = error.response ? error.response.data : error.message;
        console.error('Erro no PaySuite:', errorData);
        res.status(500).json({ 
            error: 'Falha ao conectar com PaySuite.', 
            details: errorData 
        });
    }
});

// Route: POST /webhook
// Called by PaySuite to confirm payment
app.post('/api/webhook', (req, res) => {
    const { status, reference, amount, msisdn, transaction_id } = req.body;

    console.log(`Webhook recebido: Status ${status} para Ref ${reference}`);

    if (status === 'SUCCESS' || status === 'COMPLETED' || status === 'pago') {
        // 1. Atualizar tabela de vendas
        const updateVenda = "UPDATE vendas SET status = 'pago' WHERE reference = ?";
        db.query(updateVenda, [reference], (err, result) => {
            if (err) console.error('Erro ao atualizar venda:', err);
        });

        // 2. Adicionar saldo ao estafeta (Aqui precisaríamos do ID do estafeta vinculado à referência)
        // Como o webhook geralmente não traz o ID interno, buscamos na tabela de vendas primeiro
        db.query("SELECT estafeta_id FROM vendas WHERE reference = ?", [reference], (err, rows) => {
            if (!err && rows.length > 0) {
                const estafeta_id = rows[0].estafeta_id;
                const updateCarteira = "UPDATE carteira_estafeta SET saldo = saldo + ? WHERE estafeta_id = ?";
                db.query(updateCarteira, [amount, estafeta_id], (err2, result2) => {
                    if (err2) console.error('Erro ao atualizar carteira:', err2);
                });
            }
        });

        return res.status(200).send('OK');
    }

    res.status(400).send('Pagamento não concluído.');
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
    console.log(`Servidor GoCourier rodando na porta ${PORT}`);
});
