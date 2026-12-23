window.plumbingScheduleAdmin = {
    renderForm() {
        return window.plumbingScheduleShared.render('admin');
    },

    async save() {
        try {
            await window.plumbingScheduleShared.save();
            alert('Success! The Plumbing System Maintenance Schedule has been saved.');
        } catch (error) {
            console.error('Plumbing maintenance save failed:', error);
            alert(`Unable to save the Plumbing System Maintenance Schedule.\n${error.message || 'Please try again.'}`);
        }
    }
};
