window.itEquipmentMonthlyAdmin = {
    renderForm() {
        return window.itEquipmentMonthlyShared.render("admin");
    },

    save() {
        window.itEquipmentMonthlyShared.save();
        alert("Success! The IT Equipment Monthly Checklist form has been saved.");
    }
};
