window.itEquipmentAnnualAdmin = {
    renderForm() {
        return window.itEquipmentAnnualShared.render("admin");
    },

    async save() {
        try {
            await window.itEquipmentAnnualShared.save();
            alert("Success! The IT Equipment Annual Maintenance Monitoring form has been saved.");
        } catch (error) {
            console.error("IT Equipment Annual Maintenance Monitoring save failed:", error);
            alert(`Unable to save the IT Equipment Annual Maintenance Monitoring form.\n${error.message || "Please try again."}`);
        }
    }
};