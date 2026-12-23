window.itEquipmentDailyAdmin = {
    renderForm() {
        return window.itEquipmentDailyShared.render('admin');
    },

    async save() {
        try {
            await window.itEquipmentDailyShared.save();
            alert('Success! The IT Equipment Daily Monitoring form has been saved.');
        } catch (error) {
            console.error('IT Equipment Daily Monitoring save failed:', error);
            alert(`Unable to save the IT Equipment Daily Monitoring form.\n${error.message || 'Please try again.'}`);
        }
    }
};
