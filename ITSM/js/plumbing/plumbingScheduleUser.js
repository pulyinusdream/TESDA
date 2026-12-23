window.plumbingScheduleUser = {
    renderForm() {
        return window.plumbingScheduleShared.render('user');
    },

    async save() {
        try {
            await window.plumbingScheduleShared.save();
            alert('Success! Your Plumbing System Maintenance Schedule has been submitted.');
        } catch (error) {
            console.error('Plumbing maintenance save failed:', error);
            alert(`Unable to submit the Plumbing System Maintenance Schedule.\n${error.message || 'Please try again.'}`);
        }
    }
};
