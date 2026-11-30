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

