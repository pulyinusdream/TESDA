window.itEquipmentAnnualUser = {
    renderForm() {
        return window.itEquipmentAnnualShared.render("user");
    },

    async save() {
        try {
            await window.itEquipmentAnnualShared.save();
            alert("Success! Your annual IT equipment maintenance form has been submitted.");
        } catch (error) {
            console.error("IT Equipment Annual Maintenance Monitoring save failed:", error);
            alert(`Unable to submit the annual IT equipment maintenance form.\n${error.message || "Please try again."}`);
        }
    }
};