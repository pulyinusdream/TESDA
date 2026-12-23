window.itEquipmentMonthlyUser = {
    renderForm() {
        return window.itEquipmentMonthlyShared.render("user");
    },

    async save() {
        try {
            await window.itEquipmentMonthlyShared.save();
            alert("Success! Your monthly IT equipment checklist has been submitted.");
        } catch (error) {
            console.error("Monthly IT equipment checklist save failed:", error);
            alert(`Unable to submit the monthly IT equipment checklist.\n${error.message || "Please try again."}`);
        }
    }
};
