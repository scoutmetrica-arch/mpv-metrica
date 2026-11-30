const btnEsportes = document.getElementById("btnEsportes");
const dropdown = document.getElementById("dropdownEsportes");

btnEsportes.addEventListener("click", function (event) {
    event.stopPropagation();

    dropdown.classList.toggle("ativo");
});

document.addEventListener("click", function (event) {
    if (!event.target.closest(".menu-esportes")) {
        dropdown.classList.remove("ativo");
    }
});


function mostrarCategoria(categoria) {
    // Pega todas as categorias
    const categorias = document.querySelectorAll(".categoria-faq");
    // Remove o estado ativo de todas
    categorias.forEach(function(botao) {
        botao.classList.remove("ativo");
    });

    // Pega todos os conteúdos
    const conteudos = document.querySelectorAll(".faq-conteudo");
    // Esconde todos
    conteudos.forEach(function(conteudo) {
        conteudo.classList.remove("ativo");
    });

    // Mostra a categoria escolhida
    const categoriaSelecionada =
        document.getElementById(categoria);
    categoriaSelecionada.classList.add("ativo");
    // Ativa o botão correspondente
    event.currentTarget.classList.add("ativo");

}


function abrirResposta(botao) {
    // Pega o elemento pai da pergunta
    const pergunta = botao.parentElement;

    // Verifica se já está aberta
    const estaAberta =
        pergunta.classList.contains("aberta");

    // Fecha todas as outras perguntas
    const perguntas =
        pergunta.parentElement.querySelectorAll(".pergunta");
    perguntas.forEach(function(item) {
        item.classList.remove("aberta");
    });

    // Se ela estava fechada, abre
    if (!estaAberta) {
        pergunta.classList.add("aberta");
    }
}


const abrirContato = document.getElementById("abrirContato");
const fecharContato = document.getElementById("fecharContato");
const modalContato = document.getElementById("modalContato");
const formContato = document.getElementById("formContato");
const mensagemSucesso = document.getElementById("mensagemSucesso");


// ABRIR MODAL
abrirContato.addEventListener("click", function () {
    modalContato.style.display = "flex";
});


// FECHAR MODAL
fecharContato.addEventListener("click", function () {
    modalContato.style.display = "none";
});


// FECHAR CLICANDO FORA
modalContato.addEventListener("click", function (event) {
    if (event.target === modalContato) {
        modalContato.style.display = "none";
    }
});


// ENVIAR FORMULÁRIO
formContato.addEventListener("submit", async function (event) {
    event.preventDefault();
    const dados = new FormData(formContato);
    try {
        const resposta = await fetch(formContato.action, {
            method: "POST",
            body: dados,
            headers: {
                "Accept": "application/json"
            }
        });

        if (resposta.ok) {
            // fecha a janela
            modalContato.style.display = "none";
            // limpa os campos
            formContato.reset();
            // mostra mensagem
            mensagemSucesso.style.display = "block";
            // esconde depois de 3 segundos
            setTimeout(function () {
                mensagemSucesso.style.display = "none";
            }, 3000);

        } else {
            alert("Não foi possível enviar a mensagem.");
        }

    } catch (erro) {
        alert("Ocorreu um erro ao enviar a mensagem.");
    }
});